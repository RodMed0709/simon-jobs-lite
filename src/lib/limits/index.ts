import { createHmac, randomBytes } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import type { ApiError } from "../cv/contracts";
import { ipBucket, ipNetwork, parseViewerAddress, VIEWER_ADDRESS_HEADER } from "./ip";
import { costOf, highestCost, usd, type Usage } from "./cost";
import { DynamoLimitStore, MemoryLimitStore, type LimitStore } from "./store";

/** "jobs" asks job sites and not the AI: it is counted, but takes no money. */
export type LimitKind = "chat" | "import" | "translate" | "jobs";
export type LimitResult =
  /** Call `settle` with what the model really used, to give back the rest of the money set aside. */
  | { ok: true; settle: (usage: Usage[]) => Promise<void> }
  | { ok: false; error: Extract<ApiError, "limit_ip" | "limit_global" | "model_error">; status: 429 | 503 };

export const IP_LIMITS: Record<LimitKind, number> = { chat: 400, import: 30, translate: 30, jobs: 100 };
export const GLOBAL_LIMITS: Record<LimitKind, number> = { chat: 7000, import: 1500, translate: 1500, jobs: 3000 };

/** Dollars of AI a day: for the whole site, and for one address so nobody can use up everyone's. */
export const DAILY_BUDGET_USD = 15;
export const IP_BUDGET_USD = 3;

const GLOBAL_VARIABLES: Record<LimitKind, string> = {
  chat: "LIMIT_GLOBAL_CHAT",
  import: "LIMIT_GLOBAL_IMPORT",
  translate: "LIMIT_GLOBAL_TRANSLATE",
  jobs: "LIMIT_GLOBAL_JOBS",
};
const IP_VARIABLES: Record<LimitKind, string> = {
  chat: "LIMIT_IP_CHAT",
  import: "LIMIT_IP_IMPORT",
  translate: "LIMIT_IP_TRANSLATE",
  jobs: "LIMIT_IP_JOBS",
};
/** A home or an office may share an IPv6 /48, so it gets a few times what one address does. */
const NETWORK_FACTOR = 3;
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

function refuse(reason: string): LimitResult {
  console.error(JSON.stringify({ event: "limits_unavailable", reason }));
  return UNAVAILABLE;
}

/**
 * Counts one request of this kind, sets aside the most it can cost and says whether it may go on.
 * Because the money is taken before calling the model, the day never costs more than its budget.
 * In production any missing setting or store failure refuses the request.
 */
export async function checkLimit(
  request: Request,
  kind: LimitKind,
  body: unknown,
  options: { store?: LimitStore; now?: Date } = {},
): Promise<LimitResult> {
  const production = process.env.NODE_ENV === "production";
  const store = options.store ?? defaultStore(production);
  const secret = hashSecret(production);
  const max = limitFrom(GLOBAL_VARIABLES[kind], GLOBAL_LIMITS[kind]);
  const maxPerIp = limitFrom(IP_VARIABLES[kind], IP_LIMITS[kind]);
  const budget = budgetFrom("DAILY_BUDGET_USD", DAILY_BUDGET_USD);
  const ipBudget = budgetFrom("IP_BUDGET_USD", IP_BUDGET_USD);
  if (!store) return refuse("LIMITS_TABLE");
  if (!secret) return refuse("LIMITS_SECRET");
  if (max === null) return refuse(GLOBAL_VARIABLES[kind]);
  if (maxPerIp === null) return refuse(IP_VARIABLES[kind]);
  if (budget === null) return refuse("DAILY_BUDGET_USD");
  if (ipBudget === null) return refuse("IP_BUDGET_USD");

  const ip = parseViewerAddress(request.headers.get(VIEWER_ADDRESS_HEADER)) ?? (production ? null : "127.0.0.1");
  if (!ip) return refuse("viewer_address");

  const now = options.now ?? new Date();
  const day = dayFormat.format(now);
  const expiresAt = Math.floor(now.getTime() / 1000) + DAY_SECONDS;
  // The day is part of the hash, so one address cannot be followed from day to day.
  const hash = (value: string) => createHmac("sha256", secret).update(`${day}|${value}`).digest("hex");
  const network = ipNetwork(ip);

  try {
    // The address goes first: someone over their own limit must not use up everyone's.
    if (!(await store.increment(`ip#${kind}#${day}#${hash(ipBucket(ip))}`, maxPerIp, expiresAt))) {
      return { ok: false, error: "limit_ip", status: 429 };
    }
    if (network && !(await store.increment(`net#${kind}#${day}#${hash(network)}`, maxPerIp * NETWORK_FACTOR, expiresAt))) {
      return { ok: false, error: "limit_ip", status: 429 };
    }
    if (!(await store.increment(`global#${kind}#${day}`, max, expiresAt))) {
      return { ok: false, error: "limit_global", status: 429 };
    }

    if (kind === "jobs") return { ok: true, settle: async () => {} };

    const cost = highestCost(kind, body);
    const ipSpent = `ip#usd#${day}#${hash(ipBucket(ip))}`;
    const spent = `global#usd#${day}`;
    const giveBack = (key: string, amount: number) => store.increment(key, Number.MAX_SAFE_INTEGER, expiresAt, -amount);
    if (!(await store.increment(ipSpent, ipBudget, expiresAt, cost))) return { ok: false, error: "limit_ip", status: 429 };
    if (!(await store.increment(spent, budget, expiresAt, cost))) {
      await giveBack(ipSpent, cost);
      console.warn(JSON.stringify({ event: "daily_budget_reached", day }));
      return { ok: false, error: "limit_global", status: 429 };
    }
    return {
      ok: true,
      async settle(usage) {
        const rest = cost - costOf(usage);
        // If this fails the money stays set aside: the day gets shorter, never more expensive.
        if (rest > 0) await Promise.all([giveBack(ipSpent, rest), giveBack(spent, rest)]).catch(() => {});
      },
    };
  } catch (error) {
    return refuse(error instanceof Error ? error.name : "store");
  }
}
