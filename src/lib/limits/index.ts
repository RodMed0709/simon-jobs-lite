import { createHmac, randomBytes } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import type { ApiError } from "../cv/contracts";
import { ipBucket, ipNetwork, parseViewerAddress, VIEWER_ADDRESS_HEADER } from "./ip";
import { costOf, highestCost, usd, type Usage } from "./cost";
import { DynamoLimitStore, MemoryLimitStore, type LimitStore } from "./store";

export type AiKind = "chat" | "import" | "translate";
/** "jobs" asks job sites, "mail" sends a code and "confirm" checks one: they are counted, but take no AI money. */
export type LimitKind = AiKind | "jobs" | "mail" | "confirm";
const AI_KINDS: readonly LimitKind[] = ["chat", "import", "translate"];
const isAi = (kind: LimitKind): kind is AiKind => AI_KINDS.includes(kind);
/**
 * Whose allowance pays. "open": registration is off and everybody shares one. With it on, "guest" is somebody trying
 * the sample, on a small budget of its own, and an account pays from what is left.
 */
export type Payer = "open" | "guest" | { account: string };
export type LimitResult =
  /** Call `settle` with what the model really used, to give back the rest of the money set aside. */
  | { ok: true; settle: (usage: Usage[]) => Promise<void> }
  | { ok: false; error: Extract<ApiError, "limit_ip" | "limit_global" | "model_error">; status: 429 | 503 };

export const IP_LIMITS: Record<LimitKind, number> = { chat: 400, import: 30, translate: 30, jobs: 100, mail: 20, confirm: 60 };
export const GLOBAL_LIMITS: Record<LimitKind, number> = { chat: 7000, import: 1500, translate: 1500, jobs: 3000, mail: 300, confirm: 3000 };
/** With the sample and no account. An import is never the sample. */
export const GUEST_IP_LIMITS: Record<AiKind, number> = { chat: 60, import: 0, translate: 6 };
export const GUEST_GLOBAL_LIMITS: Record<AiKind, number> = { chat: 1500, import: 0, translate: 150 };
/** Codes to one inbox, so nobody can fill somebody else's. */
export const INBOX_LIMITS = { hour: 3, day: 6 };

/** Dollars of AI a day: for the whole site, and for one address so nobody can use up everyone's. */
export const DAILY_BUDGET_USD = 15;
export const IP_BUDGET_USD = 3;
/** Part of the day's dollars kept for the sample once registration is on. The two never touch each other's share. */
export const GUEST_BUDGET_USD = 5;
export const GUEST_IP_BUDGET_USD = 1;

const GLOBAL_VARIABLES: Record<LimitKind, string> = {
  chat: "LIMIT_GLOBAL_CHAT",
  import: "LIMIT_GLOBAL_IMPORT",
  translate: "LIMIT_GLOBAL_TRANSLATE",
  jobs: "LIMIT_GLOBAL_JOBS",
  mail: "LIMIT_GLOBAL_MAIL",
  confirm: "LIMIT_GLOBAL_CONFIRM",
};
const IP_VARIABLES: Record<LimitKind, string> = {
  chat: "LIMIT_IP_CHAT",
  import: "LIMIT_IP_IMPORT",
  translate: "LIMIT_IP_TRANSLATE",
  jobs: "LIMIT_IP_JOBS",
  mail: "LIMIT_IP_MAIL",
  confirm: "LIMIT_IP_CONFIRM",
};
/** A home or an office may share an IPv6 /48, so it gets a few times what one address does. */
const NETWORK_FACTOR = 3;
/** Money is tighter: with three times the dollars, two homes could spend everyone's day. */
const NETWORK_MONEY_FACTOR = 1.5;
const DAY_SECONDS = 24 * 60 * 60;
const MIN_SECRET_LENGTH = 32;

const UNAVAILABLE: LimitResult = { ok: false, error: "model_error", status: 503 };

let memoryStore: MemoryLimitStore | undefined;
let dynamoStore: { table: string; store: DynamoLimitStore } | undefined;
let developmentSecret: string | undefined;

function defaultStore(production: boolean): LimitStore | null {
  const table = process.env.LIMITS_TABLE;
  if (table) {
    if (dynamoStore?.table !== table) {
      const client = new DynamoDBClient({ region: process.env.LIMITS_REGION || undefined, maxAttempts: 2 });
      dynamoStore = { table, store: new DynamoLimitStore(table, client) };
    }
    return dynamoStore.store;
  }
  return production ? null : (memoryStore ??= new MemoryLimitStore());
}

function hashSecret(production: boolean): string | null {
  const secret = process.env.LIMITS_SECRET;
  if (secret && secret.length >= MIN_SECRET_LENGTH) return secret;
  return production ? null : (developmentSecret ??= randomBytes(32).toString("hex"));
}

/** Null when the variable is set to something that is not a whole number. */
function limitFrom(variable: string, fallback: number): number | null {
  const value = process.env[variable]?.trim();
  if (!value) return fallback;
  return /^\d{1,9}$/.test(value) ? Number(value) : null;
}

/** Dollars from a variable such as "10" or "2.50", in millionths. Null when it is set to anything else. */
function budgetFrom(variable: string, fallback: number): number | null {
  const value = process.env[variable]?.trim();
  if (!value) return usd(fallback);
  return /^\d{1,5}(\.\d{1,2})?$/.test(value) ? usd(Number(value)) : null;
}

/** Without a table and a secret, production answers no request. */
export function limitsReady(production = process.env.NODE_ENV === "production"): boolean {
  return defaultStore(production) !== null && hashSecret(production) !== null;
}

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Mexico_City",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function today(secret: string, now: Date) {
  const day = dayFormat.format(now);
  return {
    day,
    expiresAt: Math.floor(now.getTime() / 1000) + DAY_SECONDS,
    // The day is part of the hash, so one address cannot be followed from day to day.
    hash: (value: string) => createHmac("sha256", secret).update(`${day}|${value}`).digest("hex"),
  };
}

function refuse(reason: string): LimitResult {
  console.error(JSON.stringify({ event: "limits_unavailable", reason }));
  return UNAVAILABLE;
}

type Settings = { max: number; maxPerIp: number; budget: number; ipBudget: number };

/** The limits for this payer, or the name of the variable that is wrong. */
function settingsFor(kind: LimitKind, payer: Payer): Settings | string {
  const budget = budgetFrom("DAILY_BUDGET_USD", DAILY_BUDGET_USD);
  const guestBudget = budgetFrom("GUEST_BUDGET_USD", GUEST_BUDGET_USD);
  const ipBudget = budgetFrom("IP_BUDGET_USD", IP_BUDGET_USD);
  if (budget === null) return "DAILY_BUDGET_USD";
  if (ipBudget === null) return "IP_BUDGET_USD";
  if (payer !== "open" && (guestBudget === null || guestBudget > budget)) return "GUEST_BUDGET_USD";
  if (payer === "guest" && isAi(kind)) {
    return { max: GUEST_GLOBAL_LIMITS[kind], maxPerIp: GUEST_IP_LIMITS[kind], budget: guestBudget!, ipBudget: usd(GUEST_IP_BUDGET_USD) };
  }
  const max = limitFrom(GLOBAL_VARIABLES[kind], GLOBAL_LIMITS[kind]);
  const maxPerIp = limitFrom(IP_VARIABLES[kind], IP_LIMITS[kind]);
  if (max === null) return GLOBAL_VARIABLES[kind];
  if (maxPerIp === null) return IP_VARIABLES[kind];
  return { max, maxPerIp, budget: payer === "open" ? budget : budget - guestBudget!, ipBudget };
}

/** One counter to raise, its ceiling and what to answer when it is reached. */
type Counter = [key: string, max: number, error: "limit_ip" | "limit_global"];

/**
 * Counts one request of this kind, sets aside the most it can cost and says whether it may go on.
 * Because the money is taken before calling the model, the day never costs more than its budget.
 * In production any missing setting or store failure refuses the request.
 */
export async function checkLimit(
  request: Request,
  kind: LimitKind,
  body: unknown,
  options: { store?: LimitStore; now?: Date; payer?: Payer } = {},
): Promise<LimitResult> {
  const production = process.env.NODE_ENV === "production";
  const store = options.store ?? defaultStore(production);
  const secret = hashSecret(production);
  const payer = options.payer ?? "open";
  const settings = settingsFor(kind, payer);
  if (!store) return refuse("LIMITS_TABLE");
  if (!secret) return refuse("LIMITS_SECRET");
  if (typeof settings === "string") return refuse(settings);

  const ip = parseViewerAddress(request.headers.get(VIEWER_ADDRESS_HEADER)) ?? (production ? null : "127.0.0.1");
  if (!ip) return refuse("viewer_address");

  const { day, expiresAt, hash } = today(secret, options.now ?? new Date());
  const network = ipNetwork(ip);
  const [name, money] = payer === "guest" ? [`guest-${kind}`, "guest-usd"] : [kind, "usd"];

  try {
    // The address goes first: someone over their own limit must not use up everyone's.
    const requests: Counter[] = [
      [`ip#${name}#${day}#${hash(ipBucket(ip))}`, settings.maxPerIp, "limit_ip"],
      ...(network ? [[`net#${name}#${day}#${hash(network)}`, settings.maxPerIp * NETWORK_FACTOR, "limit_ip"] satisfies Counter] : []),
      [`global#${name}#${day}`, settings.max, "limit_global"],
    ];
    for (const [key, max, error] of requests) {
      if (!(await store.increment(key, max, expiresAt))) return { ok: false, error, status: 429 };
    }
    if (!isAi(kind)) return { ok: true, settle: async () => {} };

    const cost = highestCost(kind, body);
    const purses: Counter[] = [
      [`ip#${money}#${day}#${hash(ipBucket(ip))}`, settings.ipBudget, "limit_ip"],
      ...(network ? [[`net#${money}#${day}#${hash(network)}`, settings.ipBudget * NETWORK_MONEY_FACTOR, "limit_ip"] satisfies Counter] : []),
      // Changing address does not give an account a new allowance.
      ...(typeof payer === "object" ? [[`user#${money}#${day}#${hash(payer.account)}`, settings.ipBudget, "limit_ip"] satisfies Counter] : []),
      [`global#${money}#${day}`, settings.budget, "limit_global"],
    ];
    const giveBack = (some: Counter[], amount: number) =>
      Promise.all(some.map(([key]) => store.increment(key, Number.MAX_SAFE_INTEGER, expiresAt, -amount)));
    for (const [i, [key, max, error]] of purses.entries()) {
      if (await store.increment(key, max, expiresAt, cost)) continue;
      await giveBack(purses.slice(0, i), cost);
      if (error === "limit_global") console.warn(JSON.stringify({ event: "daily_budget_reached", day, guest: payer === "guest" || undefined }));
      return { ok: false, error, status: 429 };
    }
    return {
      ok: true,
      async settle(usage) {
        const rest = cost - costOf(usage);
        // If this fails the money stays set aside: the day gets shorter, never more expensive.
        if (rest > 0) await giveBack(purses, rest).catch(() => {});
      },
    };
  } catch (error) {
    return refuse(error instanceof Error ? error.name : "store");
  }
}

/** Counts one code sent to this inbox. False when it had enough for now; null when it cannot be counted. */
export async function countInbox(inbox: string, options: { store?: LimitStore; now?: Date } = {}): Promise<boolean | null> {
  const production = process.env.NODE_ENV === "production";
  const store = options.store ?? defaultStore(production);
  const secret = hashSecret(production);
  if (!store || !secret) return null;
  const now = options.now ?? new Date();
  const { day, expiresAt, hash } = today(secret, now);
  const hour = Math.floor(now.getTime() / 3_600_000);
  try {
    return (
      (await store.increment(`inbox#${hour}#${hash(inbox)}`, INBOX_LIMITS.hour, expiresAt)) &&
      (await store.increment(`inbox#${day}#${hash(inbox)}`, INBOX_LIMITS.day, expiresAt))
    );
  } catch (error) {
    refuse(error instanceof Error ? error.name : "store");
    return null;
  }
}

/** A keyed hash for something short-lived, such as a code. Null when production has no secret. */
export function keyedHash(purpose: string, value: string): string | null {
  const secret = hashSecret(process.env.NODE_ENV === "production");
  return secret && createHmac("sha256", secret).update(`${purpose}|${value}`).digest("hex");
}
