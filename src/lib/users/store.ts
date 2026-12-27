import {
  ConditionalCheckFailedException, DeleteItemCommand, GetItemCommand, PutItemCommand, UpdateItemCommand,
  type AttributeValue, type DynamoDBClient, type UpdateItemCommandInput,
} from "@aws-sdk/client-dynamodb";
import { langSchema } from "../cv/schema";
import type { User } from "./schema";

type Change = Partial<Pick<User, "name" | "phone" | "newsSince">>;

/** `id` and every hash are lower case hex: whoever calls checks it. */
export interface UserStore {
  /** The code is kept as a hash, with no name or email next to it. `expiresAt` in epoch seconds. */
  addCode(key: string, hash: string, expiresAt: number): Promise<void>;
  /** Counts one try and returns the hash, in one atomic step. Null when it does not exist, expired or ran out of tries. */
  tryCode(key: string, now: number, maxTries: number): Promise<string | null>;
  /** True for a single caller: the code is gone afterwards. */
  useCode(key: string): Promise<boolean>;
  get(id: string): Promise<User | null>;
  put(id: string, user: User): Promise<void>;
  /** False when there is no such person. */
  edit(id: string, change: Change): Promise<boolean>;
  /** Adds a session and shortens the one it replaces. False when that one is no longer open. */
  renew(id: string, old: string, oldEnds: number, next: string, nextEnds: number): Promise<boolean>;
  endSession(id: string, session: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Downloads counted under this key, which is not tied to any person. */
  countOf(key: string): Promise<number>;
  /**
   * Adds one unless that would pass `max`, in one atomic step, and returns the count. When `file` is the last one
   * counted it returns the count as it was. Null when there is no room.
   */
  countDownload(key: string, file: string, max: number, expiresAt: number): Promise<number | null>;
}

type Code = { hash: string; expiresAt: number; tries: number };
type Downloads = { count: number; last: string; expiresAt: number };

/** For development and tests. */
export class MemoryUserStore implements UserStore {
  readonly codes = new Map<string, Code>();
  readonly users = new Map<string, User>();
  readonly downloads = new Map<string, Downloads>();

  async addCode(key: string, hash: string, expiresAt: number) {
    this.codes.set(key, { hash, expiresAt, tries: 0 });
  }
  async tryCode(key: string, now: number, maxTries: number) {
    const code = this.codes.get(key);
    if (!code || code.expiresAt <= now || code.tries >= maxTries) return null;
    code.tries++;
    return code.hash;
  }
  async useCode(key: string) {
    return this.codes.delete(key);
  }
  async get(id: string) {
    return structuredClone(this.users.get(id) ?? null);
  }
  async put(id: string, user: User) {
    this.users.set(id, structuredClone(user));
  }
  async edit(id: string, change: Change) {
    const user = this.users.get(id);
    if (user) Object.assign(user, change);
    return user !== undefined;
  }
  async renew(id: string, old: string, oldEnds: number, next: string, nextEnds: number) {
    const sessions = this.users.get(id)?.sessions;
    if (!sessions || !(old in sessions)) return false;
    Object.assign(sessions, { [old]: oldEnds, [next]: nextEnds });
    return true;
  }
  async endSession(id: string, session: string) {
    delete this.users.get(id)?.sessions[session];
  }
  async remove(id: string) {
    this.users.delete(id);
  }
  async countOf(key: string) {
    const found = this.downloads.get(key);
    return found && found.expiresAt > Date.now() / 1000 ? found.count : 0;
  }
  async countDownload(key: string, file: string, max: number, expiresAt: number) {
    const found = this.downloads.get(key);
    const { count, last } = found && found.expiresAt > Date.now() / 1000 ? found : { count: 0, last: null };
    if (last === file) return count;
    if (count >= max) return null;
    this.downloads.set(key, { count: count + 1, last: file, expiresAt });
    return count + 1;
  }
}

const S = (value: string): AttributeValue => ({ S: value });
const N = (value: number): AttributeValue => ({ N: String(value) });
const wait = () => ({ abortSignal: AbortSignal.timeout(4000) });

/**
 * Table: partition key `pk` (string), TTL on `expiresAt`. Three kinds of item: `user#<id>`, one per person with
 * their sessions inside; `code#<key>`; and `downloads#<key>`, which outlives the person. TTL clears the last two.
 */
export class DynamoUserStore implements UserStore {
  constructor(
    private readonly table: string,
    private readonly client: Pick<DynamoDBClient, "send">,
  ) {}

  private key(kind: "user" | "code" | "downloads", id: string) {
    return { TableName: this.table, Key: { pk: S(`${kind}#${id}`) } };
  }

  /** Null when the condition does not hold. */
  private async update(input: UpdateItemCommandInput) {
    try {
      return await this.client.send(new UpdateItemCommand(input), wait());
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) return null;
      throw error;
    }
  }

  async addCode(key: string, hash: string, expiresAt: number) {
    const Item = { pk: S(`code#${key}`), hash: S(hash), tries: N(0), expiresAt: N(expiresAt) };
    await this.client.send(new PutItemCommand({ TableName: this.table, Item }), wait());
  }

  async tryCode(key: string, now: number, maxTries: number) {
    // TTL may take days to delete an item, so the date is checked here.
    const done = await this.update({
      ...this.key("code", key),
      UpdateExpression: "ADD #tries :one",
      ConditionExpression: "attribute_exists(pk) AND #tries < :max AND #expires > :now",
      ExpressionAttributeNames: { "#tries": "tries", "#expires": "expiresAt" },
      ExpressionAttributeValues: { ":one": N(1), ":max": N(maxTries), ":now": N(now) },
      ReturnValues: "ALL_NEW",
    });
    return done?.Attributes?.hash?.S ?? null;
  }

  async useCode(key: string) {
    const gone = await this.client.send(new DeleteItemCommand({ ...this.key("code", key), ReturnValues: "ALL_OLD" }), wait());
    return gone.Attributes !== undefined;
  }

  async get(id: string): Promise<User | null> {
    // A consistent read: a session that was just closed must not work a moment longer.
    const { Item } = await this.client.send(new GetItemCommand({ ...this.key("user", id), ConsistentRead: true }), wait());
    if (!Item) return null;
    return {
      name: Item.name?.S ?? "",
      email: Item.email?.S ?? "",
      lang: langSchema.catch("es").parse(Item.lang?.S),
      createdAt: Item.createdAt?.S ?? "",
      confirmedAt: Item.confirmedAt?.S ?? "",
      newsSince: Item.newsSince?.S ?? null,
      phone: Item.phone?.S ?? null,
      sessions: Object.fromEntries(Object.entries(Item.sessions?.M ?? {}).map(([hash, ends]) => [hash, Number(ends.N)])),
    };
  }

  async put(id: string, user: User) {
    const Item: Record<string, AttributeValue> = {
      pk: S(`user#${id}`),
      name: S(user.name),
      email: S(user.email),
      lang: S(user.lang),
      createdAt: S(user.createdAt),
      confirmedAt: S(user.confirmedAt),
      newsSince: user.newsSince ? S(user.newsSince) : { NULL: true },
      phone: user.phone ? S(user.phone) : { NULL: true },
      sessions: { M: Object.fromEntries(Object.entries(user.sessions).map(([hash, ends]) => [hash, N(ends)])) },
    };
    await this.client.send(new PutItemCommand({ TableName: this.table, Item }), wait());
  }

  async edit(id: string, change: Change) {
    const fields = Object.entries(change);
    if (fields.length === 0) return (await this.get(id)) !== null;
    const done = await this.update({
      ...this.key("user", id),
      UpdateExpression: `SET ${fields.map((_, i) => `#f${i} = :v${i}`).join(", ")}`,
      ConditionExpression: "attribute_exists(pk)",
      ExpressionAttributeNames: Object.fromEntries(fields.map(([field], i) => [`#f${i}`, field])),
      ExpressionAttributeValues: Object.fromEntries(fields.map(([, value], i) => [`:v${i}`, value === null ? { NULL: true } : S(value)])),
    });
    return done !== null;
  }

  async renew(id: string, old: string, oldEnds: number, next: string, nextEnds: number) {
    const done = await this.update({
      ...this.key("user", id),
      UpdateExpression: "SET sessions.#old = :oldEnds, sessions.#next = :nextEnds",
      ConditionExpression: "attribute_exists(sessions.#old)",
      ExpressionAttributeNames: { "#old": old, "#next": next },
      ExpressionAttributeValues: { ":oldEnds": N(oldEnds), ":nextEnds": N(nextEnds) },
    });
    return done !== null;
  }

  async endSession(id: string, session: string) {
    await this.update({
      ...this.key("user", id),
      UpdateExpression: "REMOVE sessions.#session",
      ConditionExpression: "attribute_exists(sessions)",
      ExpressionAttributeNames: { "#session": session },
    });
  }

  async remove(id: string) {
    await this.client.send(new DeleteItemCommand(this.key("user", id)), wait());
  }

  async countOf(key: string) {
    const { Item } = await this.client.send(new GetItemCommand({ ...this.key("downloads", key), ConsistentRead: true }), wait());
    return Number(Item?.count?.N ?? 0);
  }

  async countDownload(key: string, file: string, max: number, expiresAt: number) {
    if (max < 1) return null;
    try {
      const done = await this.client.send(
        new UpdateItemCommand({
          ...this.key("downloads", key),
          UpdateExpression: "SET #last = :file, #expires = :expires ADD #count :one",
          ConditionExpression: "attribute_not_exists(#count) OR (#count < :max AND #last <> :file)",
          ExpressionAttributeNames: { "#count": "count", "#last": "last", "#expires": "expiresAt" },
          ExpressionAttributeValues: { ":one": N(1), ":max": N(max), ":file": S(file), ":expires": N(expiresAt) },
          ReturnValues: "ALL_NEW",
          ReturnValuesOnConditionCheckFailure: "ALL_OLD",
        }),
        wait(),
      );
      return Number(done.Attributes!.count.N);
    } catch (error) {
      if (!(error instanceof ConditionalCheckFailedException)) throw error;
      // Refused: there is no room, or this file was counted a moment ago and the answer got lost.
      return error.Item?.last?.S === file ? Number(error.Item.count.N) : null;
    }
  }
}
