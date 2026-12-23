/** Tries to use the AI on one's own resume without a confirmed account, through the real routes and limits. */

import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleCv } from "../../../lib/ai/fixtures";
import type { Cv } from "../../../lib/cv/schema";
import { GUEST_IP_LIMITS, INBOX_LIMITS, IP_LIMITS } from "../../../lib/limits";
import { sampleDoc } from "../../../lib/state/sample";
import { looksLikeSample } from "../../../lib/users/access";
import type { Services } from "../../../lib/users/services";
import { MemoryUserStore } from "../../../lib/users/store";

const { getModel } = vi.hoisted(() => ({ getModel: vi.fn() }));
vi.mock("../../../lib/ai/model", () => ({ getModel }));
vi.mock("node:dns/promises", () => ({ resolveMx: async () => [{ exchange: "mx", priority: 1 }] }));

import { POST as chat } from "../chat/route";
import { POST as importRoute } from "../import/route";
import { POST as translate } from "../translate/route";
import { POST as askRoute } from "./code/route";
import { POST as confirmRoute } from "./confirm/route";
import { POST as logout } from "./logout/route";
import { DELETE, GET, PATCH } from "./route";

const SITE = "http://localhost";
let store: MemoryUserStore;
let sent: { to: string; code: string }[];
let address = 0;
const logs: string[] = [];

/** A browser: it keeps its cookies and has an address of its own. */
function browser(ip = `10.0.${Math.floor(++address / 250)}.${(address % 250) + 1}`) {
  const jar = new Map<string, string>();
  async function call(route: (request: Request) => Promise<Response>, body?: unknown, extra: Record<string, string | null> = {}, method = "POST") {
    const headers = new Headers({ "content-type": "application/json", host: "localhost", origin: SITE, "cloudfront-viewer-address": `${ip}:1` });
    if (jar.size) headers.set("cookie", [...jar].map(([name, value]) => `${name}=${value}`).join("; "));
    for (const [name, value] of Object.entries(extra)) if (value === null) headers.delete(name); else headers.set(name, value);
    const response = await route(new Request(`${SITE}/api`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
      if (/Max-Age=0/.test(cookie)) jar.delete(name); else jar.set(name, value);
    }
    return response;
  }
  return { jar, call };
}
type Browser = ReturnType<typeof browser>;

/** A new inbox for each test: the counters of messages live as long as the file. */
let person = { name: "Ana Ruiz", email: "", lang: "es" };
let inbox = 0;
const own = (): Cv => sampleCv();
const chatBody = (cv: Cv, extra = {}) => ({ messages: [{ id: "u", role: "user", parts: [{ type: "text", text: "Hola" }] }], cv, lang: "es", ...extra });
const code = () => sent.at(-1)!.code;
const wrong = () => String((Number(code()) + 1) % 1_000_000).padStart(6, "0");
const errorOf = async (response: Response) => [response.status, ((await response.json()) as { error?: string }).error];
async function register(who: Browser, data = person) {
  expect((await who.call(askRoute, data)).status).toBe(200);
  expect((await who.call(confirmRoute, { ...data, code: code() })).status).toBe(200);
  return who;
}
/** 502 comes from the fake model: the door was open. */
const OPEN = 502;
const tryAll = async (who: Browser, cv = own(), extra: Record<string, string | null> = {}) => [
  (await who.call(importRoute, { text: "Mi CV", lang: "es" }, extra)).status,
  (await who.call(translate, { cv, to: "en" }, extra)).status,
];

beforeEach(() => {
  logs.length = 0;
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logs.push(args.map(String).join(" ")));
  }
  vi.stubEnv("ACCOUNTS", "on");
  vi.stubEnv("USERS_TABLE", "");
  vi.stubEnv("MAIL_FROM", "");
  vi.stubEnv("USERS_REGION", "");
  vi.stubEnv("LIMITS_TABLE", "");
  person = { ...person, email: `ana.ruiz${++inbox}@gmail.com` };
  store = new MemoryUserStore();
  sent = [];
  const services: Services = { store, mailer: { sendCode: async (to, value) => void sent.push({ to, code: value }) } };
  (globalThis as { simonUsers?: unknown }).simonUsers = { key: "||", services };
  const fail = async () => Promise.reject(new Error("fake model"));
  getModel.mockReturnValue(new MockLanguageModelV4({ doStream: fail, doGenerate: fail }));
});
afterEach(() => {
  const all = logs.join("\n");
  for (const secret of ["Ana Ruiz", "ana.ruiz", "gmail", ...sent.map((mail) => mail.code)]) expect(all).not.toContain(secret);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("without a session", () => {
  it("every AI route refuses an own resume before the model", async () => {
    const who = browser();
    getModel.mockClear();
    for (const response of [
      await who.call(importRoute, { text: "Mi CV", lang: "es" }),
      await who.call(translate, { cv: own(), to: "en" }),
      await who.call(chat, chatBody(own())),
    ]) expect(await errorOf(response)).toEqual([401, "needs_account"]);
  });

  it("an empty resume is not the sample either", async () => {
    const empty = { ...own(), experience: [], education: [], person: { ...own().person, email: "" } };
    expect(await errorOf(await browser().call(chat, chatBody(empty)))).toEqual([401, "needs_account"]);
  });

  it("saying it is the sample changes nothing", async () => {
    const who = browser();
    for (const extra of [{ sample: true }, { origin: "sample" }, { payer: "open" }, { guest: true }, { account: "x" }]) {
      const response = await who.call(chat, chatBody(own(), extra), { "x-sample": "1", "x-middleware-subrequest": "middleware" });
      expect((await errorOf(response))[1]).toMatch(/needs_account|bad_request/);
    }
  });

  it("made-up cookies do not open it", async () => {
    await register(browser());
    const id = [...store.users.keys()][0];
    const hash = Object.keys(store.users.get(id)!.sessions)[0];
    const bad = [
      "x", `${id}.`, `${id}.${"A".repeat(43)}`, `${id}.${hash}`, `${id}.${hash.slice(0, 43)}`, "__proto__.constructor",
      `${id}.${"constructor".padEnd(43, "_")}`, `${"0".repeat(64)}.${"A".repeat(43)}`, "null", "undefined", encodeURIComponent('{"id":1}'),
    ];
    for (const value of bad) expect(await tryAll(browser(), own(), { cookie: `simon-session=${value}` }), value).toEqual([401, 401]);
    expect(await tryAll(browser(), own(), { cookie: `simon-code=${id}` })).toEqual([401, 401]);
  });

  it("asking for a code is not enough, and keeps nothing about the person", async () => {
    const who = browser();
    await who.call(askRoute, person);
    expect(await tryAll(who)).toEqual([401, 401]);
    expect(store.users.size).toBe(0);
    expect(JSON.stringify([...store.codes])).not.toMatch(/ana|gmail/i);
  });
});

describe("the sample", () => {
  it.each(["es", "en"] as const)("is open to everybody in %s", async (lang) => {
    const { cv } = sampleDoc(lang);
    expect((await browser().call(translate, { cv, to: lang === "es" ? "en" : "es" })).status).toBe(OPEN);
    expect((await browser().call(chat, chatBody(cv))).status).toBe(200);
    const edited = { ...cv, person: { ...cv.person, name: "Judge", email: "" }, summary: "Other", experience: cv.experience.slice(1) };
    expect(looksLikeSample(edited)).toBe(true);
  });

  it("copied into an own resume gives a few requests, and never an import", async () => {
    const who = browser();
    const forged = own();
    forged.education = [...forged.education, sampleDoc("es").cv.education[0]];
    const statuses = [];
    for (let i = 0; i <= GUEST_IP_LIMITS.translate; i++) statuses.push((await who.call(translate, { cv: forged, to: "en" })).status);
    expect(statuses.filter((status) => status === OPEN).length).toBeLessThanOrEqual(GUEST_IP_LIMITS.translate);
    expect(statuses.at(-1)).toBe(429);
    expect((await who.call(importRoute, { text: "Mi CV", lang: "es" })).status).toBe(401);
  });

  it("still works when accounts are misconfigured or down, and nothing else does", async () => {
    vi.spyOn(store, "get").mockRejectedValue(new Error("down"));
    const cookie = `simon-session=${"0".repeat(64)}.${"A".repeat(43)}`;
    expect(await tryAll(browser(), own(), { cookie })).toEqual([503, 503]);
    expect((await browser().call(translate, { cv: sampleDoc("es").cv, to: "en" }, { cookie })).status).toBe(OPEN);
  });
});

describe("registering", () => {
  it("opens the three routes", async () => {
    const who = await register(browser());
    expect(await tryAll(who)).toEqual([OPEN, OPEN]);
    expect((await who.call(chat, chatBody(own()))).status).toBe(200);
    expect(Object.keys([...store.users.values()][0]).sort()).toEqual(["confirmedAt", "createdAt", "email", "lang", "name", "newsSince", "sessions"]);
    expect([...store.users.values()][0].newsSince).toBeNull();
  });

  it("the code works in the browser that asked, once", async () => {
    const who = browser();
    await who.call(askRoute, person);
    const body = { ...person, code: code() };
    const kept = who.jar.get("simon-code")!;
    expect(await errorOf(await browser().call(confirmRoute, body))).toEqual([400, "code_expired"]);
    expect((await who.call(confirmRoute, body)).status).toBe(200);
    expect(await errorOf(await browser().call(confirmRoute, body, { cookie: `simon-code=${kept}` }))).toEqual([400, "code_expired"]);
  });

  it("the code of one address does not confirm another", async () => {
    const who = browser();
    await who.call(askRoute, person);
    expect(await errorOf(await who.call(confirmRoute, { ...person, email: "victim@gmail.com", code: code() }))).toEqual([400, "wrong_code"]);
    expect(store.users.size).toBe(0);
  });

  it("a code allows five tries, even all at once, and then not even the right one", async () => {
    const who = browser();
    await who.call(askRoute, person);
    const answers = await Promise.all(Array.from({ length: 12 }, () => who.call(confirmRoute, { ...person, code: wrong() })));
    const errors = await Promise.all(answers.map(async (response) => (await errorOf(response))[1]));
    expect(errors.filter((error) => error === "wrong_code")).toHaveLength(5);
    expect(await errorOf(await who.call(confirmRoute, { ...person, code: code() }))).toEqual([400, "code_expired"]);
  });

  it("two confirmations at once make one session", async () => {
    const who = browser();
    await who.call(askRoute, person);
    const answers = await Promise.all([1, 2, 3].map(() => who.call(confirmRoute, { ...person, code: code() })));
    expect(answers.filter((response) => response.status === 200)).toHaveLength(1);
  });

  it("a code expires, and a new one replaces it", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T18:00:00Z") });
    const who = browser();
    await who.call(askRoute, person);
    vi.setSystemTime(new Date("2026-12-23T18:10:01Z"));
    expect(await errorOf(await who.call(confirmRoute, { ...person, code: code() }))).toEqual([400, "code_expired"]);
    const old = code();
    await who.call(askRoute, person);
    if (old !== code()) expect(await errorOf(await who.call(confirmRoute, { ...person, code: old }))).toEqual([400, "wrong_code"]);
    expect((await who.call(confirmRoute, { ...person, code: `${code().slice(0, 3)} ${code().slice(3)}` })).status).toBe(200);
  });

  it("answers the same for a known and an unknown address, without looking", async () => {
    await register(browser());
    const looked = vi.spyOn(store, "get");
    const known = await browser().call(askRoute, person);
    const unknown = await browser().call(askRoute, { ...person, email: "nobody@gmail.com" });
    expect([known.status, await known.text()]).toEqual([unknown.status, await unknown.text()]);
    expect([...known.headers.keys()]).toEqual([...unknown.headers.keys()]);
    expect(looked).not.toHaveBeenCalled();
    expect(sent.map((mail) => mail.to)).toEqual([person.email, person.email, "nobody@gmail.com"]);
  });

  it("does not fill an inbox, whatever address or spelling asks", async () => {
    const statuses = [];
    for (const email of ["eva.paz@gmail.com", "evapaz+1@gmail.com", "e.v.a.paz@googlemail.com", "EVAPAZ@gmail.com", "evapaz@gmail.com"]) {
      statuses.push((await browser().call(askRoute, { ...person, email })).status);
    }
    expect(statuses).toEqual([200, 200, 200, 429, 429]);
    expect(sent).toHaveLength(INBOX_LIMITS.hour);
  });

  it("one address cannot send codes to everybody", async () => {
    const who = browser();
    for (let i = 0; i < IP_LIMITS.mail; i++) expect((await who.call(askRoute, { ...person, email: `p${i}@empresa.mx` })).status).toBe(200);
    expect(await errorOf(await who.call(askRoute, { ...person, email: "one.more@empresa.mx" }))).toEqual([429, "too_many"]);
  });

  it("refuses throwaway, reserved, double and malformed addresses without sending", async () => {
    const who = browser();
    for (const email of ["a@mailinator.com", "a@x.yopmail.com", "a@example.com", "a@b.co,c@d.co", "a@b.co\r\nBcc: c@d.co", "a@b"]) {
      expect((await who.call(askRoute, { ...person, email })).status, email).toBe(400);
    }
    for (const email of [["a@b.co", "c@d.co"], { $ne: null }, null, 1]) expect((await who.call(askRoute, { ...person, email })).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});

describe("other websites and old sessions", () => {
  it("another origin, or none, cannot do anything", async () => {
    const who = await register(browser());
    for (const origin of ["https://evil.example", "null", null]) {
      for (const response of [
        await who.call(askRoute, person, { origin }),
        await who.call(confirmRoute, { ...person, code: "000000" }, { origin }),
        await who.call(logout, {}, { origin }),
        await who.call(PATCH, { news: true }, { origin }, "PATCH"),
        await who.call(DELETE, undefined, { origin }, "DELETE"),
        await who.call(importRoute, { text: "x", lang: "es" }, { origin }),
      ]) expect(response.status).toBe(403);
    }
    expect(store.users.size).toBe(1);
    expect((await who.call(askRoute, person, { "content-type": "text/plain" })).status).toBe(400);
  });

  it("a copied cookie stops working after signing out", async () => {
    const who = await register(browser());
    const cookie = `simon-session=${who.jar.get("simon-session")}`;
    await who.call(logout, {});
    expect(await tryAll(browser(), own(), { cookie })).toEqual([401, 401]);
  });

  it("deleting the account leaves nothing and closes every device", async () => {
    const phone = await register(browser());
    const laptop = await register(browser());
    expect(await tryAll(phone)).toEqual([OPEN, OPEN]);
    expect((await laptop.call(DELETE, undefined, {}, "DELETE")).status).toBe(200);
    expect([store.users.size, store.codes.size]).toEqual([0, 0]);
    expect(await tryAll(phone)).toEqual([401, 401]);
    // Coming back is a new account: the old cookie does not return with it.
    await register(browser());
    expect(await tryAll(phone)).toEqual([401, 401]);
  });

  it("a session ends after 60 days, and a visit renews it", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T18:00:00Z") });
    const who = await register(browser());
    const first = who.jar.get("simon-session")!;
    vi.setSystemTime(new Date("2027-01-02T18:00:00Z"));
    expect((await (await who.call(GET, undefined, {}, "GET")).json()).account).toEqual({ name: person.name, email: person.email, since: "2026-12-23T18:00:00.000Z", news: false });
    expect(who.jar.get("simon-session")).not.toBe(first);
    vi.setSystemTime(new Date("2027-01-02T18:01:01Z"));
    expect(await tryAll(browser(), own(), { cookie: `simon-session=${first}` })).toEqual([401, 401]);
    expect(await tryAll(who)).toEqual([OPEN, OPEN]);
    vi.setSystemTime(new Date("2027-03-05T18:00:00Z"));
    expect(await tryAll(who)).toEqual([401, 401]);
  });

  it("news needs a yes, and can be stopped", async () => {
    const who = await register(browser());
    const news = () => [...store.users.values()][0].newsSince;
    await who.call(PATCH, { news: true }, {}, "PATCH");
    expect(news()).not.toBeNull();
    await who.call(PATCH, { news: false, name: "Ana R." }, {}, "PATCH");
    expect(news()).toBeNull();
    expect((await who.call(PATCH, { email: "other@gmail.com" }, {}, "PATCH")).status).toBe(400);
  });
});

describe("in production", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LIMITS_SECRET", "s".repeat(32));
  });

  it("a missing setting closes the door instead of opening it", async () => {
    expect(await tryAll(browser())).toEqual([503, 503]);
    expect((await browser().call(askRoute, person)).status).toBe(503);
    expect(sent).toHaveLength(0);
  });

  it("cookies are locked to the site", async () => {
    const { setCookie } = await import("../../../lib/users/session");
    expect(setCookie("simon-session", "v", 60)).toBe("__Host-simon-session=v; Path=/; HttpOnly; SameSite=Strict; Max-Age=60; Secure");
  });
});

describe("with registration off", () => {
  it("everything is as before and the account routes do not exist", async () => {
    vi.stubEnv("ACCOUNTS", "");
    const who = browser();
    expect(await tryAll(who)).toEqual([OPEN, OPEN]);
    expect((await who.call(askRoute, person)).status).toBe(404);
    expect((await who.call(GET, undefined, {}, "GET")).status).toBe(404);
    expect(sent).toHaveLength(0);
  });
});
