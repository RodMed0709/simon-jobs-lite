import { expect, it, vi } from "vitest";
import { createAccounts, type Waiting } from "./account";

const me = { name: "Ana", email: "ana@b.co", since: "2026-12-23", news: false, phone: null, downloadsLeft: 5 };
const json = (body: object, status = 200) => Response.json(body, { status });
const draft = { name: "Ana", email: "ana@b.co", phone: "", news: false };
const pdf: Waiting = { ext: "pdf", doc: "d1" };
const CODE = "POST /api/users/code";
const CONFIRM = "POST /api/users/confirm";
const COUNT = "POST /api/users/downloads";

function setup(answers: Record<string, () => Response>, saved = new Map<string, string>()) {
  const storage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as unknown as Storage;
  const send = vi.fn(async (url: unknown, init?: RequestInit) => (answers[`${init?.method} ${url}`] ?? (() => json({ account: null })))());
  const accounts = createAccounts(send as unknown as typeof fetch, () => storage);
  accounts.configure(true);
  /** The ids of the files sent to be counted. */
  const counted = () => send.mock.calls.filter(([url]) => url === "/api/users/downloads").map(([, init]) => (JSON.parse(String(init!.body)) as { id: string }).id);
  const opened = () => vi.waitFor(() => expect(accounts.get().open).toBe(true));
  return { accounts, send, saved, counted, opened };
}

it("asks nothing when registration is off", async () => {
  const { accounts, send } = setup({});
  accounts.configure(false);
  expect(await accounts.takeDownload(pdf)).toBe("ok");
  expect(send).not.toHaveBeenCalled();
  expect(accounts.held()).toBeNull();
});

it("signs the person up, counts the file and lets it out", async () => {
  const { accounts, saved, counted, opened } = setup({ [CODE]: () => json({ sent: true }), [CONFIRM]: () => json({ account: me }), [COUNT]: () => json({ left: 4 }) });
  const ready = accounts.takeDownload(pdf);
  await opened();
  await accounts.sendCode(draft, "en");
  expect(accounts.get().step).toBe("code");
  expect(counted()).toEqual([]);
  await accounts.confirm("123456", "en");
  expect(await ready).toBe("ok");
  expect(accounts.get()).toMatchObject({ open: false, account: { ...me, downloadsLeft: 4 } });
  expect(counted()).toHaveLength(1);
  expect(saved.size).toBe(0);
});

it("somebody signed in is not asked again", async () => {
  const { accounts } = setup({ "GET /api/users": () => json({ account: me }), [COUNT]: () => json({ left: 3 }) });
  expect(await accounts.takeDownload(pdf)).toBe("ok");
  expect(accounts.get()).toMatchObject({ open: false, account: { downloadsLeft: 3 } });
});

it("closing the sign-up counts nothing and forgets the download", async () => {
  const { accounts, counted, saved, opened } = setup({});
  const ready = accounts.takeDownload(pdf);
  await opened();
  accounts.close();
  expect(await ready).toBe("closed");
  expect([counted().length, saved.size]).toEqual([0, 0]);
});

it("finds the download and the step again after the page was closed, once", async () => {
  const answers = { [CODE]: () => json({ sent: true }) };
  const first = setup(answers);
  void first.accounts.takeDownload({ ext: "docx", doc: "d1" });
  await first.opened();
  await first.accounts.sendCode({ ...draft, phone: "222 000 1234" }, "en");

  const { accounts, opened } = setup(answers, first.saved);
  const held = accounts.held();
  expect(held).toEqual({ ext: "docx", doc: "d1" });
  expect(accounts.held()).toBeNull();
  void accounts.takeDownload(held!);
  await opened();
  expect(accounts.get()).toMatchObject({ step: "code", draft: { ...draft, phone: "222 000 1234" } });
  expect(first.saved.size).toBe(1);
});

it("survives strange things left in the tab", () => {
  for (const text of ["", "{", "null", "[]", '{"step":"code"}', '{"step":"code","draft":{"name":"a","email":"b"},"waiting":{"ext":"pdf","doc":"d1"}}', '{"step":"x","draft":{"name":"a","email":"b","phone":""},"waiting":{"ext":"pdf","doc":"d"}}']) {
    expect(setup({}, new Map([["simon-lite:waiting", text]])).accounts.held(), text).toBeNull();
  }
});

it("a file whose answer got lost is the same file when tried again, and the next one is another", async () => {
  let down = true;
  const { accounts, counted } = setup({ "GET /api/users": () => json({ account: me }), [COUNT]: () => { if (down) throw new TypeError("offline"); return json({ left: 4 }); } });
  expect(await accounts.takeDownload(pdf)).toBe("network");
  down = false;
  expect(await accounts.takeDownload(pdf)).toBe("ok");
  expect(await accounts.takeDownload(pdf)).toBe("ok");
  const [lost, again, next] = counted();
  expect(again).toBe(lost);
  expect(next).not.toBe(lost);
  expect(next).toMatch(/^[\w-]{8,64}$/);
});

it("says when there are none left, and asks to sign in when the session ended", async () => {
  const answers = [() => json({ error: "signed_out" }, 401), () => json({ error: "no_downloads" }, 403)];
  const { accounts, opened } = setup({ "GET /api/users": () => json({ account: me }), [CONFIRM]: () => json({ account: me }), [COUNT]: () => answers.shift()!() });
  const ready = accounts.takeDownload(pdf);
  await opened();
  expect(accounts.get().account).toBeNull();
  await accounts.confirm("123456", "en");
  expect(await ready).toBe("no_downloads");
  expect(accounts.get().account?.downloadsLeft).toBe(0);
});

it("does not take somebody for a stranger because the server did not answer", async () => {
  const { accounts, counted } = setup({ "GET /api/users": () => json({ error: "unavailable" }, 503) });
  expect(await accounts.takeDownload(pdf)).toBe("unavailable");
  expect(accounts.get().open).toBe(false);
  expect(counted()).toEqual([]);
});

it("keeps the sign-up open and says what went wrong", async () => {
  const { accounts, send } = setup({ [CONFIRM]: () => json({ error: "wrong_code" }, 400) });
  void accounts.ask();
  await accounts.confirm("000000", "en");
  expect(accounts.get()).toMatchObject({ open: true, busy: false, error: "wrong_code" });
  send.mockClear();
  expect(await accounts.sendCode({ ...draft, phone: "call me" }, "en")).toBe(false);
  expect(accounts.get()).toMatchObject({ step: "who", error: "bad_phone" });
  expect(send).not.toHaveBeenCalled();
});

it("sends the phone only with the code", async () => {
  const { accounts, send } = setup({ [CODE]: () => json({ sent: true }), [CONFIRM]: () => json({ account: me }) });
  void accounts.ask();
  await accounts.sendCode({ ...draft, phone: "222 000 1234" }, "en");
  expect(String(send.mock.calls[0][1]!.body)).not.toContain("222");
  await accounts.confirm("123456", "en");
  expect(String(send.mock.calls[1][1]!.body)).toContain("222 000 1234");
});
