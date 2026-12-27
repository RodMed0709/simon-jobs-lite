import { ConditionalCheckFailedException, type DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkLimit, DAILY_BUDGET_USD, GLOBAL_LIMITS, GUEST_BUDGET_USD, GUEST_IP_BUDGET_USD, IP_BUDGET_USD, IP_LIMITS, type Payer,
} from "./index";
import { costOf, highestCost, usd } from "./cost";
import { ipBucket, parseViewerAddress } from "./ip";
import { DynamoLimitStore, MemoryLimitStore, type LimitStore } from "./store";

const request = (address = "198.51.100.10:46532", extra: Record<string, string> = {}) =>
  new Request("http://localhost/api/chat", { headers: { "cloudfront-viewer-address": address, ...extra } });
const NOW = new Date("2026-12-22T18:00:00Z");

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("LIMITS_SECRET", "s".repeat(32));
  vi.stubEnv("LIMITS_TABLE", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("viewer address", () => {
  it.each([
    ["198.51.100.10:46532", "198.51.100.10"],
    ["2001:db8:1:2:3:4:5:6:46532", "2001:db8:1:2:3:4:5:6"],
    ["2001:db8::1:46532", "2001:db8::1"],
    ["[2001:db8::1]:46532", "2001:db8::1"],
  ])("reads %s", (value, ip) => expect(parseViewerAddress(value)).toBe(ip));

  it.each([null, "", "198.51.100.10", "1.1.1.1:1, 2.2.2.2:2", "x:80", "1.1.1.1:99999"])("refuses %s", (value) =>
    expect(parseViewerAddress(value)).toBeNull(),
  );

  it("groups IPv6 by /64 and unwraps mapped IPv4", () => {
    expect(ipBucket("2001:db8:1:2:3:4:5:6")).toBe(ipBucket("2001:db8:1:2::9"));
    expect(ipBucket("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipBucket("::1")).toBe("0:0:0:0::/64");
    expect(ipBucket("2001:db8:1:3::9")).not.toBe(ipBucket("2001:db8:1:2::9"));
    expect(ipBucket("::ffff:198.51.100.10")).toBe("198.51.100.10");
  });
});

describe("checkLimit", () => {
  it("allows the daily number per address and then refuses", async () => {
    vi.stubEnv("IP_BUDGET_USD", "10");
    const store = new MemoryLimitStore(() => NOW.getTime());
    for (let i = 0; i < IP_LIMITS.import; i++) expect(await checkLimit(request(), "import", {}, { store, now: NOW })).toMatchObject({ ok: true });
    expect(await checkLimit(request("198.51.100.10:1"), "import", {}, { store, now: NOW })).toMatchObject({ error: "limit_ip", status: 429 });
    expect(await checkLimit(request("198.51.100.11:1"), "import", {}, { store, now: NOW })).toMatchObject({ ok: true });
    expect(await checkLimit(request(), "chat", {}, { store, now: NOW })).toMatchObject({ ok: true });
  });

  it("takes the number per address from the environment, and refuses a bad one", async () => {
    const store = new MemoryLimitStore(() => NOW.getTime());
    vi.stubEnv("LIMIT_IP_IMPORT", "1");
    expect(await checkLimit(request(), "import", {}, { store, now: NOW })).toMatchObject({ ok: true });
    expect(await checkLimit(request(), "import", {}, { store, now: NOW })).toMatchObject({ error: "limit_ip" });
    vi.stubEnv("LIMIT_IP_IMPORT", "many");
    expect(await checkLimit(request("203.0.113.9:1"), "import", {}, { store, now: NOW })).toMatchObject({ status: 503 });
  });

  it("counts an IPv6 /48 as a whole too", async () => {
    vi.stubEnv("LIMIT_IP_IMPORT", "1");
    const store = new MemoryLimitStore(() => NOW.getTime());
    const from = (subnet: number) => checkLimit(request(`2001:db8:1:${subnet}::1:443`), "import", {}, { store, now: NOW });
    for (let i = 1; i <= 3; i++) expect(await from(i)).toMatchObject({ ok: true });
    expect(await from(4)).toMatchObject({ error: "limit_ip" });
  });

  it("starts again the next day in Mexico City", async () => {
    const store = new MemoryLimitStore(() => NOW.getTime());
    for (let i = 0; i < IP_LIMITS.import; i++) await checkLimit(request(), "import", {}, { store, now: new Date("2026-12-23T05:59:00Z") });
    expect((await checkLimit(request(), "import", {}, { store, now: new Date("2026-12-23T05:59:30Z") })).ok).toBe(false);
    expect((await checkLimit(request(), "import", {}, { store, now: new Date("2026-12-23T06:00:30Z") })).ok).toBe(true);
  });

  it("applies the global limit, which a blocked address does not use up", async () => {
    vi.stubEnv("IP_BUDGET_USD", "10");
    vi.stubEnv("LIMIT_GLOBAL_IMPORT", String(IP_LIMITS.import + 1));
    const store = new MemoryLimitStore(() => NOW.getTime());
    for (let i = 0; i < IP_LIMITS.import + 5; i++) await checkLimit(request(), "import", {}, { store, now: NOW });
    expect(await checkLimit(request("203.0.113.1:1"), "import", {}, { store, now: NOW })).toMatchObject({ ok: true });
    expect(await checkLimit(request("203.0.113.2:1"), "import", {}, { store, now: NOW })).toMatchObject({ error: "limit_global" });
  });

  it("never stores the address and expires in 24 hours", async () => {
    const increment = vi.fn<LimitStore["increment"]>(async () => true);
    await checkLimit(request(), "chat", {}, { store: { increment }, now: NOW });
    expect(increment.mock.calls.map(([, max]) => max)).toEqual([IP_LIMITS.chat, usd(IP_BUDGET_USD), usd(DAILY_BUDGET_USD - GUEST_BUDGET_USD), GLOBAL_LIMITS.chat]);
    expect(increment.mock.calls[0][0]).toMatch(/^ip#chat#2026-12-22#[0-9a-f]{64}$/);
    expect(increment.mock.calls[0][2]).toBe(NOW.getTime() / 1000 + 86_400);
  });

  it("ignores the headers a client can forge", async () => {
    const keys: string[] = [];
    const store: LimitStore = { increment: async (key) => (keys.push(key), true) };
    await checkLimit(request(undefined, { "x-forwarded-for": "9.9.9.9", "x-real-ip": "9.9.9.9" }), "chat", {}, { store, now: NOW });
    await checkLimit(request(), "chat", {}, { store, now: NOW });
    expect(keys.slice(0, 4)).toEqual(keys.slice(4));
  });

  it("refuses in production when anything is missing or fails", async () => {
    const store = new MemoryLimitStore();
    const denied = { ok: false, error: "model_error", status: 503 };
    expect(await checkLimit(request(), "chat", {})).toEqual(denied);
    expect(await checkLimit(new Request("http://localhost"), "chat", {}, { store })).toEqual(denied);
    expect(await checkLimit(request(), "chat", {}, { store: { increment: () => Promise.reject(new Error("down")) } })).toEqual(denied);
    vi.stubEnv("LIMIT_GLOBAL_CHAT", "many");
    expect(await checkLimit(request(), "chat", {}, { store })).toEqual(denied);
    vi.stubEnv("LIMIT_GLOBAL_CHAT", "");
    vi.stubEnv("LIMITS_SECRET", "short");
    expect(await checkLimit(request(), "chat", {}, { store })).toEqual(denied);
  });

  it("counts job searches without touching the money for the AI", async () => {
    vi.stubEnv("LIMIT_IP_JOBS", "2");
    const keys: string[] = [];
    const memory = new MemoryLimitStore();
    const store = { increment: (key: string, ...rest: [number, number, number?]) => (keys.push(key), memory.increment(key, ...rest)) };
    const ask = () => checkLimit(request(), "jobs", {}, { store });
    expect([(await ask()).ok, (await ask()).ok]).toEqual([true, true]);
    expect(await ask()).toMatchObject({ ok: false, error: "limit_ip" });
    expect(keys.filter((key) => key.includes("usd"))).toEqual([]);
  });

  it("works in development without any setting", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("LIMITS_SECRET", "");
    expect(await checkLimit(new Request("http://localhost"), "chat", {})).toMatchObject({ ok: true });
  });
});

describe("DynamoLimitStore", () => {
  const storeWith = (send: unknown) => new DynamoLimitStore("limits", { send } as unknown as DynamoDBClient);

  it("counts with one conditional update", async () => {
    const send = vi.fn(async () => ({}));
    expect(await storeWith(send).increment("k", 40, 123)).toBe(true);
    const [command] = send.mock.calls[0] as unknown as [{ input: Record<string, unknown> }];
    expect(command.input).toMatchObject({
      TableName: "limits",
      Key: { pk: { S: "k" } },
      ConditionExpression: "attribute_not_exists(#count) OR #count <= :room",
    });
  });

  it("gives back through the client that never repeats", async () => {
    const send = vi.fn(async () => ({}));
    const once = vi.fn(async () => ({}));
    const store = new DynamoLimitStore("limits", { send } as unknown as DynamoDBClient, { send: once } as unknown as DynamoDBClient);
    await store.increment("k", 10, 1);
    await store.increment("k", 10, 1, -1);
    expect([send.mock.calls.length, once.mock.calls.length]).toEqual([1, 1]);
  });

  it("tells a reached limit from a failure", async () => {
    const reached = new ConditionalCheckFailedException({ message: "", $metadata: {} });
    expect(await storeWith(() => Promise.reject(reached)).increment("k", 1, 1)).toBe(false);
    await expect(storeWith(() => Promise.reject(new Error("down"))).increment("k", 1, 1)).rejects.toThrow("down");
  });
});

describe("daily budget", () => {
  const body = { cv: "x".repeat(4000) };
  const address = (n: number) => request(`198.51.100.${n}:4000`);

  it("never lets a burst of people pass the dollars of the day", async () => {
    vi.stubEnv("DAILY_BUDGET_USD", "1");
    const store = new MemoryLimitStore(() => NOW.getTime());
    const results = await Promise.all(Array.from({ length: 200 }, (_, i) => checkLimit(address(i + 1), "chat", body, { store, now: NOW })));
    const allowed = results.filter((result) => result.ok).length;
    expect(allowed).toBeGreaterThan(0);
    expect(allowed * highestCost("chat", body)).toBeLessThanOrEqual(usd(1));
    expect(results.at(-1)).toMatchObject({ ok: false, error: "limit_global" });
  });
  it("gives back what the model did not use", async () => {
    vi.stubEnv("GUEST_BUDGET_USD", "0");
    // Enough for one request at its highest cost, not for two.
    vi.stubEnv("DAILY_BUDGET_USD", ((1.5 * highestCost("chat", body)) / 1e6).toFixed(2));
    const store = new MemoryLimitStore(() => NOW.getTime());
    for (let i = 1; i <= 8; i++) {
      const result = await checkLimit(address(i), "chat", body, { store, now: NOW });
      expect(result.ok).toBe(true);
      if (result.ok) await result.settle([{ inputTokens: 2000, outputTokens: 100 }]);
    }
  });
  it("stops one address before it uses up everyone's", async () => {
    vi.stubEnv("IP_BUDGET_USD", ((2.5 * highestCost("chat", body)) / 1e6).toFixed(2));
    const store = new MemoryLimitStore(() => NOW.getTime());
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await checkLimit(address(1), "chat", body, { store, now: NOW }));
    expect(results.at(-1)).toMatchObject({ ok: false, error: "limit_ip" });
    expect(await checkLimit(address(2), "chat", body, { store, now: NOW })).toMatchObject({ ok: true });
  });
  describe.each<[string, Payer | ((n: number) => Payer), number, number]>([
    ["everybody, with accounts off", "open", IP_BUDGET_USD, DAILY_BUDGET_USD - GUEST_BUDGET_USD],
    ["guests", "guest", GUEST_IP_BUDGET_USD, GUEST_BUDGET_USD],
    ["a different account each time", (n) => ({ account: `a${n}` }), IP_BUDGET_USD, DAILY_BUDGET_USD - GUEST_BUDGET_USD],
  ])("one home with many IPv6 addresses: %s", (_name, payer, perAddress, perDay) => {
    /** Dollars set aside by requests that never finish, one after another, each from the next address. */
    async function spend(from: (n: number) => string, tries = 300) {
      const store = new MemoryLimitStore(() => NOW.getTime());
      const ask = (address: string, n: number) =>
        checkLimit(request(address), "chat", body, { store, now: NOW, payer: typeof payer === "function" ? payer(n) : payer });
      let granted = 0;
      for (let n = 0; n < tries; n++) if ((await ask(from(n), n)).ok) granted++;
      return { dollars: (granted * highestCost("chat", body)) / 1e6, neighbour: await ask("203.0.113.77:1", 9999) };
    }

    it("spends its own part and leaves the rest of the day alone", async () => {
      const { dollars, neighbour } = await spend((n) => `2001:db8:1:${(n % 60).toString(16)}::1:443`);
      expect(dollars).toBeGreaterThan(perAddress);
      expect(dollars).toBeLessThanOrEqual(1.5 * perAddress);
      expect(dollars).toBeLessThan(perDay / 2);
      expect(neighbour).toMatchObject({ ok: true });
    });

    it("IPv4 is counted as before: by address, and only the day stops many of them", async () => {
      const one = await spend(() => "198.51.100.9:443");
      expect(one.dollars).toBeLessThanOrEqual(perAddress);
      expect(one.dollars).toBeGreaterThan(perAddress - highestCost("chat", body) / 1e6);
      const many = await spend((n) => `198.51.100.${n % 200}:443`);
      expect(many.dollars).toBeGreaterThan(perDay - highestCost("chat", body) / 1e6);
      expect(many.neighbour).toMatchObject({ error: "limit_global" });
    });
  });

  it("gives the network back what was not used, also when a later counter refuses", async () => {
    vi.stubEnv("GUEST_BUDGET_USD", "0");
    vi.stubEnv("DAILY_BUDGET_USD", ((1.5 * highestCost("chat", body)) / 1e6).toFixed(2));
    const counts = new Map<string, number>();
    const memory = new MemoryLimitStore(() => NOW.getTime());
    const store: LimitStore = {
      increment: async (key, max, expiresAt, amount = 1) => {
        const done = await memory.increment(key, max, expiresAt, amount);
        if (done) counts.set(key, (counts.get(key) ?? 0) + amount);
        return done;
      },
    };
    const ask = (subnet: number) => checkLimit(request(`2001:db8:1:${subnet}::1:443`), "chat", body, { store, now: NOW });
    const net = () => [...counts].find(([key]) => key.startsWith("net#usd#"))![1];
    const first = await ask(1);
    expect(await ask(2)).toMatchObject({ error: "limit_global" });
    expect(net()).toBe(highestCost("chat", body));
    if (first.ok) await first.settle([{ inputTokens: 1000, outputTokens: 0 }]);
    expect(net()).toBe(costOf([{ inputTokens: 1000, outputTokens: 0 }]));
  });

  it("counts what came from the cache at its own price", () => {
    const usage = { inputTokens: 10_000, outputTokens: 0 };
    expect(costOf([usage])).toBe(11_000);
    expect(costOf([{ ...usage, inputTokenDetails: { cacheReadTokens: 9_000 } }])).toBe(1_100 + 990);
    expect(costOf([{ ...usage, inputTokenDetails: { cacheWriteTokens: 9_000 } }])).toBe(1_100 + 12_375);
  });
  it.each(["ten", "-1", "1e9"])("refuses to run with a budget of %s", async (value) => {
    vi.stubEnv("DAILY_BUDGET_USD", value);
    expect(await checkLimit(address(1), "chat", body, { store: new MemoryLimitStore(), now: NOW })).toMatchObject({ ok: false, status: 503 });
  });
});
