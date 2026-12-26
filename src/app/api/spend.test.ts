/** Tries to spend more than the day allows, or to leave the sample without its part, through the real routes and limits. */

import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sampleCv } from "../../lib/ai/fixtures";
import { translateCv } from "../../lib/ai/translate";
import { emptyCv, type Cv } from "../../lib/cv/schema";
import { GUEST_IP_BUDGET_USD, IP_BUDGET_USD } from "../../lib/limits";
import { costOf, highestCost } from "../../lib/limits/cost";
import { MemoryLimitStore } from "../../lib/limits/store";
import { sampleDoc } from "../../lib/state/sample";

const { getModel } = vi.hoisted(() => ({ getModel: vi.fn() }));
vi.mock("../../lib/ai/model", () => ({ getModel }));

import { POST as chat } from "./chat/route";
import { POST as importRoute } from "./import/route";
import { POST as translate } from "./translate/route";

const { increment } = MemoryLimitStore.prototype;
let spent: Map<string, number>;
const total = (start: string) => [...spent].reduce((sum, [key, amount]) => sum + (key.startsWith(start) ? amount : 0), 0) / 1e6;

const post = (route: (request: Request) => Promise<Response>, address: string, body: unknown) =>
  route(new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost", origin: "http://localhost", "cloudfront-viewer-address": address, "x-forwarded-for": "203.0.113.200" },
    body: JSON.stringify(body),
  }));
const talk = (cv: Cv) => ({ messages: [{ id: "u", role: "user", parts: [{ type: "text", text: "Hola" }] }], cv, lang: "es" });
const usage = (input: number, output: number) => ({ inputTokens: { total: input, noCache: input, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: output, text: output, reasoning: 0 } });

/** A model that starts to answer and never says what it used. */
const cutOff = () =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "stream-start", warnings: [] });
          controller.enqueue({ type: "text-start", id: "1" });
          controller.enqueue({ type: "text-delta", id: "1", delta: "Hola" });
          controller.close();
        },
      }),
    }),
    doGenerate: () => Promise.reject(new Error("cut")),
  });

beforeEach(() => {
  for (const method of ["info", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation(() => {});
  spent = new Map();
  const counters = new MemoryLimitStore();
  vi.spyOn(MemoryLimitStore.prototype, "increment").mockImplementation(async (key, max, expiresAt, amount = 1) => {
    const done = await increment.call(counters, key, max, expiresAt, amount);
    if (done) spent.set(key, (spent.get(key) ?? 0) + amount);
    return done;
  });
  for (const name of ["ACCOUNTS", "LIMITS_TABLE", "DAILY_BUDGET_USD", "GUEST_BUDGET_USD", "IP_BUDGET_USD"]) vi.stubEnv(name, "");
  getModel.mockReturnValue(cutOff());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** Every address asks many times at once, as a script would. */
async function flood(addresses: string[], cv: Cv) {
  for (const address of addresses) {
    const answers = await Promise.all(Array.from({ length: 40 }, () => post(chat, address, talk(cv))));
    await Promise.all(answers.map((answer) => answer.text()));
  }
}

it("an answer that was cut off is not free", async () => {
  const answer = await post(chat, "198.51.100.1:1", talk(sampleCv()));
  await answer.text();
  expect(total("global#usd")).toBeGreaterThan(0);
});

it("with the day used up by many addresses, the sample still answers and nothing else does", async () => {
  await flood(Array.from({ length: 12 }, (_, n) => `198.51.100.${n}:1`), sampleCv());
  expect(total("global#")).toBeLessThanOrEqual(15);
  expect((await post(chat, "203.0.113.1:1", talk(sampleCv()))).status).toBe(429);
  expect((await post(importRoute, "203.0.113.1:1", { text: "Mi CV", lang: "es" })).status).toBe(429);

  expect((await post(chat, "203.0.113.2:1", talk(sampleDoc("en").cv))).status).toBe(200);
  // 502 comes from the fake model: the limits let it through.
  expect((await post(translate, "203.0.113.2:1", { cv: sampleDoc("en").cv, to: "es" })).status).toBe(502);
});

it("saying it is the sample does not give an address more money", async () => {
  await flood(["198.51.100.1:1"], sampleDoc("es").cv);
  expect(total("ip#usd")).toBeLessThanOrEqual(IP_BUDGET_USD);
  await flood(Array.from({ length: 10 }, (_, n) => `198.51.101.${n}:1`), sampleCv());
  const before = total("ip#usd");
  await flood(["198.51.100.1:1", "198.51.100.77:1"], sampleDoc("es").cv);
  expect(total("ip#usd") - before).toBeLessThanOrEqual(GUEST_IP_BUDGET_USD);
  expect(total("global#")).toBeLessThanOrEqual(15);
});

it("a translation of thousands of tiny texts never costs more than what was set aside", async () => {
  const entries = Array.from({ length: 20 }, (_, i) => ({ id: `e${i}`, title: "a", subtitle: "", location: "", start: "", end: "", bullets: Array<string>(20).fill("a") }));
  const cv = { ...emptyCv("es"), custom: Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, title: "t", entries })) };
  const model = new MockLanguageModelV4({
    // The longest answer there can be, and useless, so that every text is asked for again.
    doGenerate: async ({ prompt }) => ({
      content: [{ type: "text", text: '{"items":[]}' }],
      finishReason: { unified: "stop", raw: undefined },
      usage: usage(JSON.stringify(prompt).length / 2, 4000),
      warnings: [],
    }),
  });
  const { usage: used } = await translateCv(model, { cv, to: "en" });
  expect(costOf(used)).toBeLessThanOrEqual(highestCost("translate", { cv, to: "en" }));
});

it("a translation counts the calls that failed and the ones still running", async () => {
  const cv = { ...emptyCv("es"), experience: Array.from({ length: 10 }, (_, i) => ({ id: `e${i}`, role: "", company: "", location: "", start: "", end: "", bullets: ["palabra ".repeat(70), "palabra ".repeat(70)] })) };
  let calls = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      // The first round of two brings nothing. In the next ones a call fails while the other goes on.
      const n = ++calls;
      if (n > 2 && n % 2) throw new Error("cut");
      if (n > 2) await new Promise((done) => setTimeout(done, 20));
      return { content: [{ type: "text", text: '{"items":[]}' }], finishReason: { unified: "stop", raw: undefined }, usage: usage(10, 10), warnings: [] };
    },
  });
  const { usage: used } = await translateCv(model, { cv, to: "en" });
  expect(used).toHaveLength(calls);
  expect(costOf(used)).toBeNull();
});
