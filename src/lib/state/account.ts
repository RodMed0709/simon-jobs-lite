/** Who is signed in, and the sign-up that opens when the server or the page needs an account. Quiet when registration is off. */

import type { Lang } from "../cv/schema";
import type { Account, UsersError } from "../users/schema";

/** What the person was about to do. A phone may close the page while they read their email, so it waits in this tab. */
export type Waiting = { kind: "file"; text: string } | { kind: "scratch" };
export type Draft = { name: string; email: string; news: boolean };
export type AccountError = UsersError | "network";

export type AccountState = {
  on: boolean;
  /** Undefined until the server says. */
  account: Account | null | undefined;
  open: boolean;
  step: "who" | "code";
  draft: Draft;
  busy: boolean;
  error: AccountError | null;
  /** When the last code was sent, to space out the next one. */
  sentAt: number;
};

const WAITING_KEY = "simon-lite:waiting";
type Held = Pick<AccountState, "step" | "draft" | "sentAt"> & { waiting: Waiting | null };

export const noAccount: AccountState = {
  on: false,
  account: undefined,
  open: false,
  step: "who",
  draft: { name: "", email: "", news: false },
  busy: false,
  error: null,
  sentAt: 0,
};

const isHeld = (value: unknown): value is Held => {
  const held = value as Held | null;
  return typeof held?.draft?.email === "string" && typeof held.draft.name === "string" && ["who", "code"].includes(held.step);
};

export function createAccounts(send: typeof fetch, storage: () => Storage | null) {
  let state = noAccount;
  let waiting: Waiting | null = null;
  let asking: { promise: Promise<boolean>; done: (signedIn: boolean) => void } | null = null;
  const listeners = new Set<() => void>();

  function update(next: Partial<AccountState>) {
    state = { ...state, ...next };
    if (state.open) hold();
    listeners.forEach((listener) => listener());
  }

  function hold() {
    const { step, draft, sentAt } = state;
    try {
      storage()?.setItem(WAITING_KEY, JSON.stringify({ step, draft, sentAt, waiting } satisfies Held));
    } catch {}
  }

  async function call(path: string, method: string, body?: object): Promise<{ account?: Account | null; error?: AccountError }> {
    try {
      const response = await send(`/api/users${path}`, {
        method,
        ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
      });
      const data = (await response.json().catch(() => ({}))) as { account?: Account | null; error?: AccountError };
      return response.ok ? data : { error: data.error ?? "unavailable" };
    } catch {
      return { error: "network" };
    }
  }

  /** Runs one request at a time and shows its error. True when it went well. */
  async function run(path: string, method: string, body: object | undefined, done: Partial<AccountState>): Promise<boolean> {
    if (state.busy) return false;
    update({ busy: true, error: null });
    const { error, account } = await call(path, method, body);
    if (error) update({ busy: false, error, ...(error === "signed_out" ? { account: null } : {}) });
    else update({ busy: false, ...done, ...(account === undefined ? {} : { account }) });
    return !error;
  }

  function forget() {
    waiting = null;
    try {
      storage()?.removeItem(WAITING_KEY);
    } catch {}
  }

  function finish(signedIn: boolean) {
    forget();
    const done = asking?.done;
    asking = null;
    // Closed by mistake, it opens again where it was: the code still works.
    update({ open: false, error: null, ...(signedIn ? { step: "who" } : {}) });
    done?.(signedIn);
  }

  /** Opens the sign-up. The answer is false when the person closes it. */
  function ask(forWhat: Waiting | null = null): Promise<boolean> {
    if (!asking) {
      const { promise, resolve } = Promise.withResolvers<boolean>();
      asking = { promise, done: resolve };
    }
    waiting = forWhat ?? waiting;
    update({ open: true, error: null });
    return asking.promise;
  }

  const load = async () => {
    if (!state.on || state.account !== undefined) return;
    const { account, error } = await call("", "GET");
    if (!error && state.account === undefined) update({ account: account ?? null });
  };

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    configure(on: boolean) {
      state = { ...state, on };
    },
    load,
    ask,
    /** True at once when there is nothing to ask. */
    async ensure(forWhat: Waiting): Promise<boolean> {
      if (!state.on) return true;
      await load();
      if (!state.account) return ask(forWhat);
      forget();
      return true;
    },
    /** What was waiting when the page was closed halfway, with the sign-up as it was. */
    held(): Waiting | null {
      if (!state.on) return null;
      try {
        const held: unknown = JSON.parse(storage()?.getItem(WAITING_KEY) ?? "null");
        if (!isHeld(held) || !held.waiting) return null;
        state = { ...state, step: held.step, draft: held.draft, sentAt: held.sentAt };
        return held.waiting;
      } catch {
        return null;
      }
    },
    sendCode: (draft: Draft, lang: Lang) => {
      update({ draft });
      return run("/code", "POST", { name: draft.name, email: draft.email, lang }, { step: "code", sentAt: Date.now() });
    },
    async confirm(code: string, lang: Lang): Promise<boolean> {
      const ok = await run("/confirm", "POST", { ...state.draft, lang, code }, {});
      if (ok) finish(true);
      return ok;
    },
    changeEmail: () => update({ step: "who", error: null }),
    close: () => finish(false),
    edit: (change: { name?: string; news?: boolean }) => run("", "PATCH", change, {}),
    signOut: () => run("/logout", "POST", {}, { draft: noAccount.draft }),
    remove: () => run("", "DELETE", undefined, { draft: noAccount.draft }),
    /** Sends a request to the AI. When the server wants an account, asks for it and sends the same request again. */
    async withAccount(request: () => Promise<Response>): Promise<Response> {
      const response = await request();
      if (response.status !== 401 || !state.on) return response;
      update({ account: null });
      return (await ask()) ? request() : response;
    },
  };
}

export const accounts = createAccounts(
  (...args) => fetch(...args),
  () => (typeof window === "undefined" ? null : window.sessionStorage),
);
