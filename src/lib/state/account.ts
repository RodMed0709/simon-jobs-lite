/** Who is signed in, the sign-up that opens to download a resume, and the count of downloads. Quiet when registration is off. */

import { track } from "../analytics";
import type { Lang } from "../cv/schema";
import { parsePhone } from "../users/phone";
import type { Account, UsersError } from "../users/schema";

/** What the person was about to do. A phone may close the page while they read their email, so it waits in this tab. */
export type Waiting = { ext: "pdf" | "docx"; doc: string };
export type Draft = { name: string; email: string; phone: string; news: boolean };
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
type Answer = { account?: Account | null; left?: number; error?: AccountError };
type Held = Pick<AccountState, "step" | "draft" | "sentAt"> & { waiting: Waiting | null };

export const noAccount: AccountState = {
  on: false,
  account: undefined,
  open: false,
  step: "who",
  draft: { name: "", email: "", phone: "", news: false },
  busy: false,
  error: null,
  sentAt: 0,
};

const isHeld = (value: unknown): value is Held => {
  const held = value as Held | null;
  const draft = held?.draft;
  return [draft?.name, draft?.email, draft?.phone].every((text) => typeof text === "string") && ["who", "code"].includes(held!.step);
};

export function createAccounts(send: typeof fetch, storage: () => Storage | null) {
  let state = noAccount;
  let waiting: Waiting | null = null;
  /** The file being counted. It stays while nobody knows whether the server heard, so trying again counts it once. */
  let counting: string | null = null;
  /** The sign-up counts as opened once per visit, and going on with one is not opening it. */
  let seen = false;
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

  async function call(path: string, method: string, body?: object): Promise<Answer> {
    try {
      const response = await send(`/api/users${path}`, {
        method,
        ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
      });
      const data = (await response.json().catch(() => ({}))) as Answer;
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
      if (!seen) track("signup_open");
      seen = true;
    }
    waiting = forWhat ?? waiting;
    update({ open: true, error: null });
    return asking.promise;
  }

  /** What went wrong, if anything did. */
  const load = async (): Promise<AccountError | null> => {
    if (!state.on || state.account !== undefined) return null;
    const { account, error } = await call("", "GET");
    if (!error && state.account === undefined) update({ account: account ?? null });
    return error ?? null;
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
    /**
     * Asked with the file already made: may it go out? Signs the person up when needed and counts the download. The
     * answer is "ok", "closed" when they did not sign up, or what went wrong.
     */
    async takeDownload(forWhat: Waiting): Promise<"ok" | "closed" | AccountError> {
      if (!state.on) return "ok";
      // Not knowing who this is, it is better to say so than to ask a registered person to sign up.
      const unknown = await load();
      if (unknown) return unknown;
      for (;;) {
        if (!state.account && !(await ask(forWhat))) return "closed";
        counting ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
        const { left, error } = await call("/downloads", "POST", { id: counting });
        if (error !== "network" && error !== "unavailable") counting = null;
        if (!error) {
          if (state.account) update({ account: { ...state.account, downloadsLeft: left ?? state.account.downloadsLeft } });
          return "ok";
        }
        if (error !== "signed_out") {
          if (error === "no_downloads" && state.account) update({ account: { ...state.account, downloadsLeft: 0 } });
          return error;
        }
        // The session ended somewhere else: sign in and go on.
        update({ account: null });
      }
    },
    /** What was waiting when the page was closed halfway, with the sign-up as it was. It is told once. */
    held(): Waiting | null {
      if (!state.on || asking) return null;
      try {
        const held: unknown = JSON.parse(storage()?.getItem(WAITING_KEY) ?? "null");
        if (!isHeld(held) || !held.waiting) return null;
        storage()?.removeItem(WAITING_KEY);
        seen = true;
        state = { ...state, step: held.step, draft: held.draft, sentAt: held.sentAt };
        return held.waiting;
      } catch {
        return null;
      }
    },
    sendCode: async (draft: Draft, lang: Lang): Promise<boolean> => {
      const phoneIsFine = parsePhone(draft.phone) !== undefined;
      update({ draft, error: phoneIsFine ? null : "bad_phone" });
      if (!phoneIsFine) return false;
      // The phone waits here until the code is typed back.
      return run("/code", "POST", { name: draft.name, email: draft.email, lang }, { step: "code", sentAt: Date.now() });
    },
    async confirm(code: string, lang: Lang): Promise<boolean> {
      const ok = await run("/confirm", "POST", { ...state.draft, lang, code }, {});
      if (ok) {
        track("signup_done");
        finish(true);
      }
      return ok;
    },
    forgetError: () => update({ error: null }),
    changeEmail: () => update({ step: "who", error: null }),
    close: () => finish(false),
    edit: (change: { name?: string; phone?: string; news?: boolean }) => run("", "PATCH", change, {}),
    signOut: () => run("/logout", "POST", {}, { draft: noAccount.draft }),
    remove: () => run("", "DELETE", undefined, { draft: noAccount.draft }),
  };
}

export const accounts = createAccounts(
  (...args) => fetch(...args),
  () => (typeof window === "undefined" ? null : window.sessionStorage),
);
