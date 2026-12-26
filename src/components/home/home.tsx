"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { accounts } from "@/lib/state/account";
import { sampleDoc } from "@/lib/state/sample";
import { openScratch, store } from "@/lib/state/store";
import { useAccount } from "../account/use-account";
import { AnalyticsBar, AnalyticsLink } from "../analytics/analytics";
import { LangSwitch, Wordmark } from "../chrome";
import { Dialog } from "../dialog";
import { useDoc, useUi } from "../hooks";
import { Icon } from "../icons";
import { Demo } from "./demo";
import { DropZone } from "./drop-zone";
import { HowItWorks } from "./how-it-works";
import { Benefits, Closing, Compare, Problem, SimonJobs } from "./pitch";
import { useImport } from "./use-import";

/** The front page: upload a file, start from scratch or see the example. */
export function Home() {
  const { lang, t } = useUi();
  const router = useRouter();
  const { doc, unreadable } = useDoc();
  const [over, setOver] = useState(false);
  const [waiting, setWaiting] = useState<(() => void) | null>(null);
  const [leaving, startLeaving] = useTransition();

  const upload = useImport(lang, t, (next) => leaveWith(() => store.open(next)));

  const { on: registering, account } = useAccount(true);

  async function scratch() {
    if (await accounts.ensure({ kind: "scratch" })) leaveWith(() => openScratch(store, lang));
  }

  /** The page was closed halfway through signing up: go on from there. */
  const goOn = useEffectEvent(() => {
    const held = accounts.held();
    if (held?.kind === "file") void upload.loadText(held.text);
    else if (held) void scratch();
  });
  useEffect(() => goOn(), []);

  /** Opening a CV replaces the saved one, so a real one is never lost without asking. */
  function guard(go: () => void) {
    if (doc && doc.origin !== "sample") setWaiting(() => go);
    else go();
  }

  function leaveWith(open: () => void) {
    open();
    startLeaving(() => router.push("/editor"));
  }

  function drop(event: React.DragEvent) {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file && !upload.busy) guard(() => void upload.load(file));
  }

  const name = doc?.cv.person.name.trim();

  return (
    <div
      className="home"
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={drop}
    >
      <a className="skip" href="#main">{t.skip}</a>
      <header className="home-top">
        <Wordmark />
        <LangSwitch />
      </header>

      <main id="main">
        <section className="hero">
          <div className="hero-words">
            <h1>
              {t.home.headline[0]} <mark>{t.home.headline[1]}</mark>
            </h1>
            <p className="lead">{t.home.lead}</p>
            {doc && doc.origin !== "sample" ? (
              <Link className="btn btn-line hero-resume" href="/editor">
                {name ? t.home.resumeOf(name) : t.home.resume}
              </Link>
            ) : null}
            {unreadable ? <p className="hero-note" role="status">{t.home.unreadable}</p> : null}
          </div>

          <div className="desk" id="upload">
            <DropZone t={t} upload={upload} over={over} onFile={(file) => guard(() => void upload.load(file))} />
            <div className="other-ways" aria-busy={leaving}>
              <button type="button" className="way way-sample" disabled={upload.busy || leaving} onClick={() => guard(() => leaveWith(() => store.open(sampleDoc(lang))))}>
                <Icon name="spark" size={26} />
                <strong>{t.home.sample}</strong>
                <span>{t.home.sampleHint}</span>
                <Icon name="goTo" size={24} />
              </button>
              {registering ? <p className="desk-note">{t.home.downloadNote}</p> : null}
              <button type="button" className="way way-scratch" disabled={upload.busy || leaving} onClick={() => guard(() => void scratch())}>
                <strong>{t.home.scratch}</strong>
                <span>{t.home.scratchHint}</span>
              </button>
              {leaving && !upload.busy ? (
                <p className="way-wait" role="status"><span className="scribble" aria-hidden="true" /> {t.editor.opening}</p>
              ) : null}
            </div>
            <ul className="privacy">
              {(["lock", "spark", "person"] as const).map((icon, i) => (
                <li key={icon}><Icon name={icon} size={22} /> {t.home.privacy[i]}</li>
              ))}
            </ul>
          </div>
        </section>

        <AnalyticsBar />
        <HowItWorks t={t} />
        <Demo t={t} />
        <Problem t={t} />
        <Benefits t={t} />
        <Compare t={t} />
        <SimonJobs t={t} />
        <Closing t={t} />
      </main>

      <footer className="home-foot">
        <a href="https://simonjobs.com.mx" rel="noopener noreferrer">{t.madeBy}</a>
        {registering ? (
          <span className="foot-links">
            <Link href="/privacy">{t.account.noticeTitle}</Link>
            {account ? <Link href="/account">{t.account.mine}</Link> : null}
          </span>
        ) : null}
        <AnalyticsLink />
      </footer>

      {waiting ? (
        <Dialog
          title={t.replace.title}
          onClose={() => setWaiting(null)}
          actions={[
            { label: t.replace.keep, onClick: () => setWaiting(null) },
            {
              label: t.replace.go,
              tone: "main",
              onClick: () => {
                setWaiting(null);
                waiting();
              },
            },
          ]}
        >
          <p>{t.replace.text}</p>
        </Dialog>
      ) : null}
    </div>
  );
}
