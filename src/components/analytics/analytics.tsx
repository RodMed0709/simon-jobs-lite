"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { analytics } from "@/lib/analytics";
import type { AnalyticsState } from "@/lib/analytics/analytics";
import type { Choice } from "@/lib/analytics/choice";
import { LangSwitch, Wordmark } from "../chrome";
import { useUi } from "../hooks";

const off: AnalyticsState = { id: null, choice: null, signal: false };
const FirstState = createContext(off);

function useAnalytics() {
  const first = useContext(FirstState);
  return useSyncExternalStore(analytics.subscribe, analytics.get, () => first);
}

/** `first`: what the server read for this visit, so the question is in the page from the start or not at all. */
export function AnalyticsProvider({ first, children }: { first: AnalyticsState; children: ReactNode }) {
  const pathname = usePathname();
  // While rendering, so the pages inside can already count. The server has no person to remember.
  useState(() => {
    if (typeof window !== "undefined") analytics.configure(first);
  });
  useEffect(() => analytics.page(pathname), [pathname]);
  return (
    <FirstState value={first}>
      {pathname === "/editor" || pathname === "/privacy" ? null : <AnalyticsBar />}
      {children}
    </FirstState>
  );
}

/**
 * The question, inside the page so it never covers anything. It goes above every page but the editor, which needs all its
 * height. On a phone that would push the upload button out of sight, so there the front page has its own, further down.
 */
export function AnalyticsBar() {
  const { t } = useUi();
  const { id, choice, signal } = useAnalytics();
  if (!id || choice || signal) return null;
  return (
    <section className="measure-bar" aria-label={t.analytics.title}>
      <p>{t.analytics.ask} <Link href="/privacy#measurement">{t.analytics.more}</Link></p>
      <Answers />
    </section>
  );
}

/** Both answers look the same on purpose. Before the first one they are plain buttons, not a pressed state. */
function Answers() {
  const { t } = useUi();
  const { choice } = useAnalytics();
  const pressed = (answer: Choice) => (choice ? choice === answer : undefined);
  return (
    <div className="measure-answers">
      <button type="button" className="btn btn-plain" aria-pressed={pressed("no")} onClick={() => analytics.choose("no")}>{t.analytics.reject}</button>
      <button type="button" className="btn btn-plain" aria-pressed={pressed("yes")} onClick={() => analytics.choose("yes")}>{t.analytics.accept}</button>
    </div>
  );
}

/** Where to change the answer later. Nothing when this deployment does not measure. */
export function AnalyticsLink() {
  const { t } = useUi();
  const { id } = useAnalytics();
  return id ? <span className="foot-links"><Link href="/privacy#measurement">{t.analytics.link}</Link></span> : null;
}

/** What the privacy page says about measuring, with the answer and the means to change it. */
export function AnalyticsNotice() {
  const { t } = useUi();
  const { id, choice, signal } = useAnalytics();
  if (!id) return null;
  return (
    <section id="measurement">
      <h2>{t.analytics.title}</h2>
      {t.analytics.text.map((text) => <p key={text}>{text}</p>)}
      <p role="status"><strong>{signal ? t.analytics.now.signal : t.analytics.now[choice ?? "none"]}</strong></p>
      {signal ? null : <Answers />}
    </section>
  );
}

type Responsible = Record<"name" | "address" | "email", string | null>;

/** The privacy page of a deployment that measures but has no registration: there is nothing else to tell. */
export function AnalyticsPrivacyPage({ responsible }: { responsible: Responsible }) {
  const { t } = useUi();
  const { blanks } = t.notice;
  return (
    <div className="plain-page">
      <header className="home-top"><Wordmark /><LangSwitch /></header>
      <main id="main">
        <h1>{t.account.noticeTitle}</h1>
        {Object.values(responsible).every(Boolean) ? null : <p className="plain-draft">{t.notice.draft}</p>}
        <p>{t.analytics.who(responsible.name ?? blanks.name, responsible.address ?? blanks.address, responsible.email ?? blanks.email)}</p>
        <AnalyticsNotice />
        <p><Link href="/">{t.editor.goHome}</Link></p>
      </main>
    </div>
  );
}
