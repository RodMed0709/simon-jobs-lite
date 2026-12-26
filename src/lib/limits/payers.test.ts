import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { checkLimit, GUEST_GLOBAL_LIMITS, type Payer } from "./index";
import { MemoryLimitStore } from "./store";

const NOW = new Date("2026-12-23T18:00:00Z");
let store: MemoryLimitStore;
const ask = (payer: Payer, n: number) =>
  checkLimit(new Request("http://localhost", { headers: { "cloudfront-viewer-address": `198.51.${n >> 8}.${n & 255}:1` } }), "translate", {}, { store, now: NOW, payer });
/** How many requests that never give their money back fit in the day, each from its own address. */
async function fit(payer: (n: number) => Payer, from: number) {
  let n = 0;
  while (n < 400 && (await ask(payer(n), from + n)).ok) n++;
  return n;
}

beforeEach(() => {
  store = new MemoryLimitStore(() => NOW.getTime());
  vi.stubEnv("DAILY_BUDGET_USD", "6");
  vi.stubEnv("GUEST_BUDGET_USD", "2");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("the sample and the accounts share the day without touching each other's part", async () => {
  const guests = await fit(() => "guest", 0);
  expect(guests).toBeGreaterThan(0);
  expect(guests).toBeLessThan(GUEST_GLOBAL_LIMITS.translate);
  const members = await fit((n) => ({ account: `a${n}` }), 500);
  // Two dollars against four.
  expect(Math.abs(members - 2 * guests)).toBeLessThanOrEqual(2);
  expect(await ask("guest", 1000)).toMatchObject({ error: "limit_global" });
});

it("an account that changes address keeps its allowance", async () => {
  vi.stubEnv("IP_BUDGET_USD", "0.5");
  const one = await fit(() => ({ account: "a" }), 0);
  expect(await ask({ account: "a" }, 900)).toMatchObject({ error: "limit_ip" });
  expect(one).toBeLessThan(10);
  expect(await ask({ account: "b" }, 901)).toMatchObject({ ok: true });
});

it("refuses a part for the sample larger than the day", async () => {
  vi.stubEnv("GUEST_BUDGET_USD", "7");
  expect(await ask("guest", 1)).toMatchObject({ status: 503 });
  expect(await ask({ account: "a" }, 1)).toMatchObject({ status: 503 });
  expect(await ask("open", 1)).toMatchObject({ ok: true });
});

it("somebody without an account shares the accounts' part, so the day never costs more", async () => {
  const visitors = await fit(() => "address", 0);
  expect(visitors).toBeGreaterThan(0);
  expect(await ask({ account: "a" }, 1000)).toMatchObject({ error: "limit_global" });
  // Four dollars of six: the sample keeps its two.
  const guests = await fit(() => "guest", 2000);
  expect(Math.abs(visitors - 2 * guests)).toBeLessThanOrEqual(2);
});

it("the sample gives an address no larger day", async () => {
  vi.stubEnv("IP_BUDGET_USD", "0.5");
  const alone = await fit(() => "address", 0);
  store = new MemoryLimitStore(() => NOW.getTime());
  let n = 0;
  while ((await ask("address", 7)).ok) n++;
  expect(await ask("guest", 7)).toMatchObject({ error: "limit_ip" });
  expect(n).toBeLessThan(alone);
  expect(await ask("guest", 8)).toMatchObject({ ok: true });
});
