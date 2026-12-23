import { expect, it, vi } from "vitest";
import { createAccounts } from "./account";

const me = { name: "Ana", email: "ana@b.co", since: "2026-12-23", news: false };
const json = (body: object, status = 200) => Response.json(body, { status });
const draft = { name: "Ana", email: "ana@b.co", news: false };

function setup(answers: Record<string, () => Response>, saved = new Map<string, string>()) {
  const storage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as unknown as Storage;
  const send = vi.fn(async (url: unknown, init?: RequestInit) => (answers[`${init?.method} ${url}`] ?? (() => json({ account: null })))());
  const accounts = createAccounts(send as unknown as typeof fetch, () => storage);
  accounts.configure(true);
  return { accounts, send, saved };
}

it("asks nothing when registration is off", async () => {
  const { accounts, send } = setup({});
  accounts.configure(false);
  expect(await accounts.ensure({ kind: "scratch" })).toBe(true);
  const refused = json({ error: "needs_account" }, 401);
  expect(await accounts.withAccount(async () => refused)).toBe(refused);
  expect(send).not.toHaveBeenCalled();
  expect(accounts.held()).toBeNull();
});

it("goes on with what the person was doing once they confirm", async () => {
  const { accounts, saved } = setup({ "POST /api/users/code": () => json({ sent: true }), "POST /api/users/confirm": () => json({ account: me }) });
  const ready = accounts.ensure({ kind: "file", text: "My resume" });
  await vi.waitFor(() => expect(accounts.get().open).toBe(true));
  await accounts.sendCode(draft, "en");
  expect(accounts.get().step).toBe("code");
  expect([...saved.values()].join()).toContain("My resume");
  await accounts.confirm("123456", "en");
  expect(await ready).toBe(true);
  expect(accounts.get()).toMatchObject({ open: false, account: me });
  expect(saved.size).toBe(0);
});

it("finds the resume and the step again after the page was closed", async () => {
  const answers = { "POST /api/users/code": () => json({ sent: true }) };
  const first = setup(answers);
  void first.accounts.ensure({ kind: "file", text: "My resume" });
  await vi.waitFor(() => expect(first.accounts.get().open).toBe(true));
  await first.accounts.sendCode(draft, "en");

  const { accounts } = setup(answers, first.saved);
  const held = accounts.held();
  expect(held).toEqual({ kind: "file", text: "My resume" });
  void accounts.ensure(held!);
  await vi.waitFor(() => expect(accounts.get()).toMatchObject({ open: true, step: "code", draft }));
});

it("sends the same request again after signing up, and gives back the refusal when it is closed", async () => {
  const { accounts } = setup({ "POST /api/users/confirm": () => json({ account: me }) });
  const request = vi.fn(async () => json({ error: "needs_account" }, 401)).mockImplementationOnce(async () => json({ error: "needs_account" }, 401));
  const closed = accounts.withAccount(request);
  await vi.waitFor(() => expect(accounts.get().open).toBe(true));
  accounts.close();
  expect((await closed).status).toBe(401);
  expect(request).toHaveBeenCalledTimes(1);

  request.mockImplementationOnce(async () => json({}, 401)).mockImplementationOnce(async () => json({ ok: true }));
  const again = accounts.withAccount(request);
  await vi.waitFor(() => expect(accounts.get().open).toBe(true));
  await accounts.confirm("123456", "en");
  expect((await again).status).toBe(200);
});

it("keeps the sign-up open and says what went wrong", async () => {
  const { accounts } = setup({ "POST /api/users/confirm": () => json({ error: "wrong_code" }, 400) });
  void accounts.ask();
  await accounts.confirm("000000", "en");
  expect(accounts.get()).toMatchObject({ open: true, busy: false, error: "wrong_code" });
});
