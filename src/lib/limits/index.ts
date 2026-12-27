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
/** Whose allowance pays: the address ("open"), an account, or only the part kept for the sample ("guest"). */
export type Payer = "open" | "guest" | { account: string };
export type LimitResult =
  /** Call `settle` with what the model really used, to give back the rest of the money set aside. */
  | { ok: true; settle: (usage: Usage[]) => Promise<void> }
  | { ok: false; error: Extract<ApiError, "limit_ip" | "limit_global" | "model_error">; status: 429 | 503 };

export const IP_LIMITS: Record<LimitKind, number> = { chat: 400, import: 30, translate: 30, jobs: 100, mail: 20, confirm: 60 };
export const GLOBAL_LIMITS: Record<LimitKind, number> = { chat: 7000, import: 1500, translate: 1500, jobs: 3000, mail: 100, confirm: 3000 };
/** From the part kept for the sample. An import is never the sample. */
export const GUEST_IP_LIMITS: Record<AiKind, number> = { chat: 60, import: 0, translate: 6 };
export const GUEST_GLOBAL_LIMITS: Record<AiKind, number> = { chat: 1500, import: 0, translate: 150 };
/** Codes to one inbox, so nobody can fill somebody else's. */
export const INBOX_LIMITS = { hour: 3, day: 6 };
/**
 * Codes sent in a day that nobody has typed back. Each one may be a message to an inbox that does not exist, and too
 * many of those make Amazon SES pause the whole AWS account. A code typed back frees its own place and no more, so a
 * day with real people grows up to GLOBAL_LIMITS.mail, and nobody can earn room for made-up addresses.
 */
export const UNCONFIRMED_LIMITS = { ip: 5, network: 8, day: 20 };

/** Dollars of AI a day: for the whole site, and for one address so nobody can use up everyone's. */
export const DAILY_BUDGET_USD = 15;
export const IP_BUDGET_USD = 3;
/** Part of the day's dollars that only the sample can use, so it still answers after somebody used up the rest. */
export const GUEST_BUDGET_USD = 5;
/** Without GUEST_BUDGET_USD, a small day keeps this part of itself instead. */
const GUEST_SHARE = 1 / 3;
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

// Next bundles each route on its own; the global lets them count together while developing.
const shared = globalThis as typeof globalThis & { simonLimits?: MemoryLimitStore };
let dynamoStore: { table: string; store: DynamoLimitStore } | undefined;
let developmentSecret: string | undefined;

function defaultStore(production: boolean): LimitStore | null {
  const table = process.env.LIMITS_TABLE;
  if (table) {
    if (dynamoStore?.table !== table) {
      const region = process.env.LIMITS_REGION || undefined;
      const once = new DynamoDBClient({ region, maxAttempts: 1 });
      dynamoStore = { table, store: new DynamoLimitStore(table, new DynamoDBClient({ region, maxAttempts: 2 }), once) };
    }
    return dynamoStore.store;
  }
  return production ? null : (shared.simonLimits ??= new MemoryLimitStore());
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

type Settings = { max: number; maxPerIp: number; budget: number; ipBudget: number; addressBudget: number; guestBudget: number };

/** The limits for this payer, or the name of the variable that is wrong. */
function settingsFor(kind: LimitKind, payer: Payer): Settings | string {
  const budget = budgetFrom("DAILY_BUDGET_USD", DAILY_BUDGET_USD);
  if (budget === null) return "DAILY_BUDGET_USD";
  const guestBudget = budgetFrom("GUEST_BUDGET_USD", Math.min(GUEST_BUDGET_USD, (budget / 1e6) * GUEST_SHARE));
  const ipBudget = budgetFrom("IP_BUDGET_USD", IP_BUDGET_USD);
  if (ipBudget === null) return "IP_BUDGET_USD";
  if (guestBudget === null || guestBudget > budget) return "GUEST_BUDGET_USD";
  if (payer === "guest" && isAi(kind)) {
    return { max: GUEST_GLOBAL_LIMITS[kind], maxPerIp: GUEST_IP_LIMITS[kind], budget: guestBudget, ipBudget: usd(GUEST_IP_BUDGET_USD), addressBudget: ipBudget, guestBudget };
  }
  const max = limitFrom(GLOBAL_VARIABLES[kind], GLOBAL_LIMITS[kind]);
  const maxPerIp = limitFrom(IP_VARIABLES[kind], IP_LIMITS[kind]);
  if (max === null) return GLOBAL_VARIABLES[kind];
  if (maxPerIp === null) return IP_VARIABLES[kind];
  return { max, maxPerIp, budget: budget - guestBudget, ipBudget, addressBudget: ipBudget, guestBudget };
}

/** One counter to raise, its ceiling and what to answer when it is reached. */
type Counter = [key: string, max: number, error: "limit_ip" | "limit_global"];

/** A negative amount is a debt: it is written down even past the ceiling. */
const giveBack = (store: LimitStore, counters: Counter[], amount: number, expiresAt: number) =>
  Promise.all(counters.map(([key]) => store.increment(key, Number.MAX_SAFE_INTEGER, expiresAt, -amount)));

/** Raises all of them or none. Returns the one that was full. */
async function take(store: LimitStore, counters: Counter[], amount: number, expiresAt: number): Promise<Counter | null> {
  for (const [i, counter] of counters.entries()) {
    if (await store.increment(counter[0], counter[1], expiresAt, amount)) continue;
    await giveBack(store, counters.slice(0, i), amount, expiresAt);
    return counter;
  }
  return null;
}

const addressOf = (request: Request, production: boolean) =>
  parseViewerAddress(request.headers.get(VIEWER_ADDRESS_HEADER)) ?? (production ? null : "127.0.0.1");

/**
 * Counts one request of this kind, sets aside the most it can cost and says whether it may go on.
 * Because the money is taken before calling the model, the day never costs more than its budget.
 * With `sample`, a request that finds the day used up can still pay from the part kept for the sample.
 * In production any missing setting or store failure refuses the request.
 */
export async function checkLimit(
  request: Request,
  kind: LimitKind,
  body: unknown,
  options: { store?: LimitStore; now?: Date; payer?: Payer; sample?: boolean } = {},
): Promise<LimitResult> {
  const production = process.env.NODE_ENV === "production";
  const store = options.store ?? defaultStore(production);
  const secret = hashSecret(production);
  const payer = options.payer ?? "open";
  const settings = settingsFor(kind, payer);
  if (!store) return refuse("LIMITS_TABLE");
  if (!secret) return refuse("LIMITS_SECRET");
  if (typeof settings === "string") return refuse(settings);

  const ip = addressOf(request, production);
  if (!ip) return refuse("viewer_address");

  const { day, expiresAt, hash } = today(secret, options.now ?? new Date());
  const network = ipNetwork(ip);
  const [name, money] = payer === "guest" ? [`guest-${kind}`, "guest-usd"] : [kind, "usd"];

  try {
    // The address goes first: someone over their own limit must not use up everyone's.
    const requests: Counter[] = [
      [`ip#${name}#${day}#${hash(ipBucket(ip))}`, settings.maxPerIp, "limit_ip"],
      ...(network ? [[`net#${name}#${day}#${hash(network)}`, settings.maxPerIp * NETWORK_FACTOR, "limit_ip"] satisfies Counter] : []),
    ];
    const everyone: Counter = [`global#${name}#${day}`, settings.max, "limit_global"];
    // Asking for a code is not sending one: `takeMail` counts those.
    if (!isAi(kind) && kind !== "mail") requests.push(everyone);
    for (const [key, max, error] of requests) {
      if (!(await store.increment(key, max, expiresAt))) return { ok: false, error, status: 429 };
    }
    if (!isAi(kind)) return { ok: true, settle: async () => {} };

    const cost = highestCost(kind, body);
    const pursesOf = (money: string, perIp: number): Counter[] => [
      [`ip#${money}#${day}#${hash(ipBucket(ip))}`, perIp, "limit_ip"],
      ...(network ? [[`net#${money}#${day}#${hash(network)}`, perIp * NETWORK_MONEY_FACTOR, "limit_ip"] satisfies Counter] : []),
    ];
    const own: Counter[] = [
      ...pursesOf(money, settings.ipBudget),
      // The sample counts in what the address may spend in all, so using both gives no more.
      ...(payer === "guest" ? pursesOf("usd", settings.addressBudget) : []),
      // Changing address does not give an account a new allowance.
      ...(typeof payer === "object" ? [[`user#${money}#${day}#${hash(payer.account)}`, settings.ipBudget, "limit_ip"] satisfies Counter] : []),
    ];
    /** Null when the money of the day, or its number of requests, is used up. */
    const pay = async (purses: Counter[], count: Counter): Promise<LimitResult | null> => {
      const full = await take(store, purses, cost, expiresAt);
      if (full?.[2] === "limit_ip") return { ok: false, error: "limit_ip", status: 429 };
      if (full) return null;
      if (!(await store.increment(count[0], count[1], expiresAt))) {
        await giveBack(store, purses, cost, expiresAt);
        return null;
      }
      return {
        ok: true,
        async settle(usage) {
          const spent = costOf(usage);
          // Without a figure, or if this fails, the money stays set aside: the day gets shorter, never more expensive.
          if (spent !== null && spent !== cost) await giveBack(store, purses, cost - spent, expiresAt).catch(() => {});
        },
      };
    };

    const paid = await pay([...own, [`global#${money}#${day}`, settings.budget, "limit_global"]], everyone);
    if (paid) return paid;
    console.warn(JSON.stringify({ event: "daily_budget_reached", day, guest: payer === "guest" || undefined }));
    if (options.sample && payer !== "guest") {
      // The address still pays from its own allowance, so the sample does not give anybody more.
      const kept: Counter[] = [...own, ...pursesOf("guest-usd", usd(GUEST_IP_BUDGET_USD)), [`global#guest-usd#${day}`, settings.guestBudget, "limit_global"]];
      const rest = await pay(kept, [`global#guest-${kind}#${day}`, GUEST_GLOBAL_LIMITS[kind], "limit_global"]);
      if (rest) return rest;
    }
    return { ok: false, error: "limit_global", status: 429 };
  } catch (error) {
    return refuse(error instanceof Error ? error.name : "store");
  }
}

/** The counters of codes nobody has typed back: this address, its network and the day. */
function unconfirmed(ip: string, { day, hash }: ReturnType<typeof today>): Counter[] {
  const network = ipNetwork(ip);
  return [
    [`ip#unconfirmed#${day}#${hash(ipBucket(ip))}`, UNCONFIRMED_LIMITS.ip, "limit_ip"],
    ...(network ? [[`net#unconfirmed#${day}#${hash(network)}`, UNCONFIRMED_LIMITS.network, "limit_ip"] satisfies Counter] : []),
    [`global#unconfirmed#${day}`, UNCONFIRMED_LIMITS.day, "limit_global"],
  ];
}

export type MailTurn = { ok: true; notSent: () => Promise<void> } | { ok: false; error: "limit_ip" | "limit_global" | "unavailable" };

/**
 * Asked right before sending a code, with the address already checked: may this one go out? If the mailer then
 * refuses the message, `notSent` gives the turn back.
 */
export async function takeMail(request: Request, inbox: string, options: { store?: LimitStore; now?: Date } = {}): Promise<MailTurn> {
  const production = process.env.NODE_ENV === "production";
  const store = options.store ?? defaultStore(production);
  const secret = hashSecret(production);
  const ip = addressOf(request, production);
  const max = limitFrom(GLOBAL_VARIABLES.mail, GLOBAL_LIMITS.mail);
  const missing = !store ? "LIMITS_TABLE" : !secret ? "LIMITS_SECRET" : max === null ? GLOBAL_VARIABLES.mail : !ip ? "viewer_address" : null;
  if (!store || !secret || max === null || !ip) {
    refuse(missing!);
    return { ok: false, error: "unavailable" };
  }
  const now = options.now ?? new Date();
  const counting = today(secret, now);
  const { day, expiresAt, hash } = counting;
  const counters: Counter[] = [
    [`inbox#${Math.floor(now.getTime() / 3_600_000)}#${hash(inbox)}`, INBOX_LIMITS.hour, "limit_ip"],
    [`inbox#${day}#${hash(inbox)}`, INBOX_LIMITS.day, "limit_ip"],
    ...unconfirmed(ip, counting),
    [`global#mail#${day}`, max, "limit_global"],
  ];
  try {
    const full = await take(store, counters, 1, expiresAt);
    if (!full) return { ok: true, notSent: async () => void (await giveBack(store, counters, 1, expiresAt).catch(() => {})) };
    const [key, , error] = full;
    // For whoever runs the site: nobody else can sign up today.
    if (error === "limit_global") console.warn(JSON.stringify({ event: "codes_stopped", day, reason: key.includes("unconfirmed") ? "unconfirmed" : "daily_limit" }));
    return { ok: false, error };
  } catch (error) {
    refuse(error instanceof Error ? error.name : "store");
    return { ok: false, error: "unavailable" };
  }
}

/** A code was typed back: that inbox is real. If this fails there is only less room. */
export async function mailConfirmed(request: Request, options: { store?: LimitStore; now?: Date } = {}): Promise<void> {
  const production = process.env.NODE_ENV === "production";
  const store = options.store ?? defaultStore(production);
  const secret = hashSecret(production);
  const ip = addressOf(request, production);
  if (!store || !secret || !ip) return;
  const counting = today(secret, options.now ?? new Date());
  await giveBack(store, unconfirmed(ip, counting), 1, counting.expiresAt).catch(() => {});
}

/** A keyed hash for something short-lived, such as a code. Null when production has no secret. */
export function keyedHash(purpose: string, value: string): string | null {
  const secret = hashSecret(process.env.NODE_ENV === "production");
  return secret && createHmac("sha256", secret).update(`${purpose}|${value}`).digest("hex");
}
