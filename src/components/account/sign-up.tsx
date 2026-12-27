"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { accounts } from "@/lib/state/account";
import { suggestEmail } from "@/lib/users/email";
import { MAX_PHONE } from "@/lib/users/phone";
import { MAX_NAME } from "@/lib/users/schema";
import { Dialog } from "../dialog";
import { useUi } from "../hooks";
import { useAccount } from "./use-account";

/** Seconds before another code can be asked for. */
const PAUSE = 30;

/** The sign-up, over the page that asked for it: name, email and maybe a phone first, then the code. */
export function SignUp() {
  const { open, step } = useAccount();
  const { t } = useUi();
  if (!open) return null;
  return (
    <Dialog title={step === "who" ? t.account.title : t.account.codeTitle} onClose={accounts.close} actions={[]}>
      {step === "who" ? <Who /> : <Code />}
    </Dialog>
  );
}

function Problem() {
  const { error } = useAccount();
  const { t } = useUi();
  return <p id="account-error" className="account-error" role="alert">{error ? t.account.errors[error] : null}</p>;
}

function Who() {
  const { draft, busy, error } = useAccount();
  const { lang, t } = useUi();
  const [name, setName] = useState(draft.name);
  const [email, setEmail] = useState(draft.email);
  const [phone, setPhone] = useState(draft.phone);
  const [news, setNews] = useState(draft.news);
  /** The address the page already asked about, so it asks once. */
  const [asked, setAsked] = useState("");
  const meant = asked === email ? suggestEmail(email) : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (suggestEmail(email) && asked !== email) {
      accounts.forgetError();
      return setAsked(email);
    }
    void accounts.sendCode({ name: name.trim(), email: email.trim(), phone: phone.trim(), news }, lang);
  }

  return (
    <form className="account-form" onSubmit={submit}>
      <p>{t.account.why}</p>
      <label htmlFor="account-name">{t.account.name}</label>
      <input id="account-name" autoComplete="name" required maxLength={MAX_NAME} value={name} aria-invalid={error === "bad_name" || undefined} onChange={(event) => setName(event.target.value)} />
      <label htmlFor="account-email">{t.account.email}</label>
      <input
        id="account-email"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        // Back from the code to correct it.
        autoFocus={Boolean(draft.email)}
        maxLength={254}
        value={email}
        aria-invalid={error === "bad_email" || error === "throwaway" || undefined}
        aria-describedby="account-error account-meant"
        onChange={(event) => setEmail(event.target.value)}
      />
      <p id="account-meant" className="account-meant" role="status">
        {meant ? (
          <>
            {t.account.meant(meant)}{" "}
            <button type="button" className="link" onClick={() => setEmail(meant)}>{t.account.useIt}</button>
          </>
        ) : null}
      </p>
      <label htmlFor="account-phone">{t.account.phone}</label>
      <input
        id="account-phone"
        type="tel"
        autoComplete="tel"
        maxLength={MAX_PHONE}
        value={phone}
        aria-invalid={error === "bad_phone" || undefined}
        aria-describedby="account-error"
        onChange={(event) => setPhone(event.target.value)}
      />
      <label className="account-check">
        <input type="checkbox" checked={news} onChange={(event) => setNews(event.target.checked)} />
        <span>{t.account.news}</span>
      </label>
      <Problem />
      <div className="dialog-actions">
        <button type="submit" className="btn btn-main" disabled={busy}>{busy ? t.account.sending : meant ? t.account.sendAnyway : t.account.send}</button>
        <button type="button" className="btn btn-plain" onClick={accounts.close}>{t.account.notNow}</button>
      </div>
      <p className="account-small">
        {t.account.notice} <Link href="/privacy" target="_blank">{t.account.noticeLink}</Link>
      </p>
    </form>
  );
}

function Code() {
  const { draft, busy, error, sentAt } = useAccount();
  const { lang, t } = useUi();
  const [code, setCode] = useState("");
  const [left, setLeft] = useState(PAUSE);
  const input = useRef<HTMLInputElement>(null);

  // The button that sent the code was off while it was checked, and lost the focus.
  useEffect(() => {
    if (error && !busy) input.current?.focus();
  }, [error, busy]);

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil(PAUSE - (Date.now() - sentAt) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [sentAt]);

  function submit(event: FormEvent) {
    event.preventDefault();
    void accounts.confirm(code, lang);
  }

  return (
    <form className="account-form" onSubmit={submit}>
      <p>{t.account.codeText} <strong className="account-to">{draft.email}</strong></p>
      <label htmlFor="account-code">{t.account.code}</label>
      <input
        ref={input}
        id="account-code"
        className="account-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        required
        autoFocus
        value={code}
        aria-invalid={error === "wrong_code" || error === "code_expired" || undefined}
        aria-describedby="account-error account-help"
        onChange={(event) => setCode(event.target.value)}
      />
      <Problem />
      <div className="dialog-actions">
        <button type="submit" className="btn btn-main" disabled={busy || code.replace(/\D/g, "").length !== 6}>{busy ? t.account.checking : t.account.confirm}</button>
      </div>
      <p id="account-help" className="account-small">{t.account.codeHelp}</p>
      <div className="account-other">
        <button type="button" className="link" disabled={busy || left > 0} onClick={() => void accounts.sendCode(draft, lang)}>
          {left > 0 ? t.account.againIn(left) : t.account.again}
        </button>
        <button type="button" className="link" onClick={accounts.changeEmail}>{t.account.otherEmail}</button>
      </div>
    </form>
  );
}
