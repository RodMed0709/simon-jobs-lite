import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sampleCv } from "../ai/fixtures";
import { checkLimit, GUEST_GLOBAL_LIMITS, type Payer } from "./index";
import { MemoryLimitStore } from "./store";

const NOW = new Date("2026-12-23T18:00:00Z");
let store: MemoryLimitStore;
const ask = (payer: Payer, n: number) =>
  checkLimit(new Request("http://localhost", { headers: { "cloudfront-viewer-address": `198.51.${n >> 8}.${n & 255}:1` } }), "translate", { cv: sampleCv(), to: "en" }, { store, now: NOW, payer });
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
  expect(await ask("open", 1)).toMatchObject({ status: 503 });
});

it.each([["guest", "open"], ["open", "guest"]] as const)("one address gets no more by using the %s part and then the %s part", async (first, second) => {
  vi.stubEnv("IP_BUDGET_USD", "0.5");
  const same = async (payer: Payer) => {
    let n = 0;
    while (n < 400 && (await ask(payer, 700)).ok) n++;
    return n;
  };
  store = new MemoryLimitStore(() => NOW.getTime());
  const most = await same("open");
  store = new MemoryLimitStore(() => NOW.getTime());
  expect((await same(first)) + (await same(second))).toBe(most);
});
