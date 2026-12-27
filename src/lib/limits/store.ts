import {
  ConditionalCheckFailedException,
  DynamoDBClient,
  UpdateItemCommand,
} from "@aws-sdk/client-dynamodb";

export interface LimitStore {
  /**
   * Adds `amount` (one by default) to `key` unless that would pass `max`, in a single atomic step.
   * Returns false, without counting, when the limit was reached.
   * `expiresAt` (epoch seconds) applies only when the key is new.
   */
  increment(key: string, max: number, expiresAt: number, amount?: number): Promise<boolean>;
}

/** For development and tests: each process has its own counters. */
export class MemoryLimitStore implements LimitStore {
  private readonly counters = new Map<string, { count: number; expiresAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  async increment(key: string, max: number, expiresAt: number, amount = 1): Promise<boolean> {
    const seconds = this.now() / 1000;
    for (const [other, counter] of this.counters) {
      if (counter.expiresAt <= seconds) this.counters.delete(other);
    }
    const counter = this.counters.get(key) ?? { count: 0, expiresAt };
    if (counter.count + amount > max) return false;
    this.counters.set(key, { ...counter, count: counter.count + amount });
    return true;
  }
}

/** Table: partition key `pk` (string), no sort key, TTL on `expiresAt`. */
export class DynamoLimitStore implements LimitStore {
  constructor(
    private readonly table: string,
    private readonly client: Pick<DynamoDBClient, "send">,
    /** Gives back without trying again: a repeated refund would let the day pass its budget. */
    private readonly once = client,
  ) {}

  async increment(key: string, max: number, expiresAt: number, amount = 1): Promise<boolean> {
    if (amount > max) return false;
    try {
      await (amount < 0 ? this.once : this.client).send(
        new UpdateItemCommand({
          TableName: this.table,
          Key: { pk: { S: key } },
          UpdateExpression: "SET #expires = if_not_exists(#expires, :expires) ADD #count :amount",
          ConditionExpression: "attribute_not_exists(#count) OR #count <= :room",
          ExpressionAttributeNames: { "#count": "count", "#expires": "expiresAt" },
          ExpressionAttributeValues: {
            ":amount": { N: String(amount) },
            ":room": { N: String(max - amount) },
            ":expires": { N: String(expiresAt) },
          },
        }),
        { abortSignal: AbortSignal.timeout(4000) },
      );
      return true;
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) return false;
      throw error;
    }
  }
}
