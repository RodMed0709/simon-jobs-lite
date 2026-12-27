"use client";

import { localeOf } from "@/lib/lang";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import { accounts } from "@/lib/state/account";
import { MAX_PHONE } from "@/lib/users/phone";
import { MAX_NAME, type Account } from "@/lib/users/schema";
import { LangSwitch, Wordmark } from "../chrome";
import { Dialog } from "../dialog";
import { useUi } from "../hooks";
import { useAccount } from "./use-account";

/** Everything the server keeps about the person, with the means to correct it, stop the news and delete it. */
export function AccountPage() {
  const { account, error } = useAccount(true);
  const { t } = useUi();
  /** Deleted a moment ago: say so. */
  const [gone, setGone] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  // The button that had the focus went away with the account.
  useEffect(() => {
    if (gone) title.current?.focus();
  }, [gone]);

  return (
    <div className="plain-page">
      <header className="home-top"><Wordmark /><LangSwitch /></header>
      <main id="main">
        <h1 ref={title} tabIndex={-1}>{t.account.mine}</h1>
        {account ? (
          <Details key={account.email} account={account} onGone={() => setGone(true)} />
        ) : (
          <>
            <p role="status">{account === undefined ? t.account.looking : gone ? t.account.gone : t.account.signedOut}</p>
            {account === null && !gone ? <button type="button" className="btn btn-main" onClick={() => void accounts.ask()}>{t.account.enter}</button> : null}
          </>
        )}
        {account ? null : <p className="account-error" role="alert">{error && account !== null ? t.account.errors[error] : null}</p>}
        <p><Link href="/">{t.editor.goHome}</Link></p>
        <p><Link href="/privacy">{t.account.noticeTitle}</Link></p>
      </main>
    </div>
  );
}

function Details({ account, onGone }: { account: Account; onGone: () => void }) {
  const { lang, t } = useUi();
  const { busy, error } = useAccount();
  const [name, setName] = useState(account.name);
  const [phone, setPhone] = useState(account.phone ?? "");
  const [saved, setSaved] = useState(false);
  const [removing, setRemoving] = useState(false);
  return (
    <>
      <p>{t.account.mineText}</p>
      <dl className="account-facts">
        <dt>{t.account.email}</dt>
        <dd>{account.email}</dd>
        <dt>{t.account.since}</dt>
        <dd>{new Date(account.since).toLocaleDateString(localeOf[lang], { dateStyle: "long" })}</dd>
        <dt>{t.account.downloads}</dt>
        <dd>{account.downloadsLeft}</dd>
      </dl>
      <form
        className="account-row"
        onSubmit={async (event) => {
          event.preventDefault();
          setSaved(await accounts.edit({ name: name.trim(), phone: phone.trim() }));
        }}
      >
        <label>
          {t.account.name}
          <input required maxLength={MAX_NAME} autoComplete="name" value={name} onChange={(event) => { setName(event.target.value); setSaved(false); }} />
        </label>
        <label>
          {t.account.phone}
          <input type="tel" maxLength={MAX_PHONE} autoComplete="tel" value={phone} aria-invalid={error === "bad_phone" || undefined} aria-describedby="account-problem account-phone-hint" onChange={(event) => { setPhone(event.target.value); setSaved(false); }} />
        </label>
        <button type="submit" className="btn btn-plain" disabled={busy || (name.trim() === account.name && phone.trim() === (account.phone ?? ""))}>{t.account.save}</button>
      </form>
      <p id="account-problem" className="account-error" role="alert">{error ? t.account.errors[error] : null}</p>
      <p id="account-phone-hint" className="account-small">{t.account.phoneHint}</p>
      <p role="status">{saved ? t.account.saved : null}</p>
      <label className="account-check">
        <input type="checkbox" checked={account.news} disabled={busy} onChange={(event) => void accounts.edit({ news: event.target.checked })} />
        <span>{t.account.news}</span>
      </label>
      <div className="dialog-actions">
        <button type="button" className="btn btn-plain" disabled={busy} onClick={() => void accounts.signOut()}>{t.account.signOut}</button>
        <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setRemoving(true)}>{t.account.remove}</button>
      </div>
      {removing ? (
        <Dialog
          title={t.account.removeTitle}
          onClose={() => setRemoving(false)}
          actions={[
            { label: t.cancel, onClick: () => setRemoving(false) },
            {
              label: t.account.removeGo,
              tone: "danger",
              disabled: busy,
              onClick: async () => {
                if (await accounts.remove()) onGone();
                else setRemoving(false);
              },
            },
          ]}
        >
          <p>{t.account.removeText}</p>
        </Dialog>
      ) : null}
    </>
  );
}

type Responsible = Record<"name" | "address" | "email", string | null>;

export function PrivacyPage({ responsible, children }: { responsible: Responsible; children?: ReactNode }) {
  const { t } = useUi();
  const blanks: Dictionary["notice"]["blanks"] = t.notice.blanks;
  const filled = { name: responsible.name ?? blanks.name, address: responsible.address ?? blanks.address, email: responsible.email ?? blanks.email };
  return (
    <div className="plain-page">
      <header className="home-top"><Wordmark /><LangSwitch /></header>
      <main id="main">
        <h1>{t.account.noticeTitle}</h1>
        {Object.values(responsible).every(Boolean) ? null : <p className="plain-draft">{t.notice.draft}</p>}
        {t.notice.sections(filled.name, filled.address, filled.email).map(([title, ...paragraphs]) => (
          <section key={title}>
            <h2>{title}</h2>
            {paragraphs.map((text) => <p key={text}>{text}</p>)}
          </section>
        ))}
        {children}
        <p><Link href="/account">{t.account.mine}</Link></p>
        <p><Link href="/">{t.editor.goHome}</Link></p>
      </main>
    </div>
  );
}
