"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/i18n";
import { importCv } from "@/lib/state/api";
import { failureOf, isLimit } from "@/lib/state/chat";
import { sampleDoc } from "@/lib/state/sample";
import { newDoc } from "@/lib/state/doc";
import { openScratch, store } from "@/lib/state/store";
import { Axolotl } from "./brand/axolotl";
import { LangSwitch, Wordmark } from "./chrome";
import { Dialog } from "./dialog";
import { useDoc, useUi } from "./hooks";

type ImportCode = keyof Dictionary["importErrors"];
type Problem = { kind: "file"; code: ImportCode } | { kind: "api"; code: keyof Dictionary["apiErrors"] };

export function Home() {
  const { lang, t } = useUi();
  const router = useRouter();
  const { doc, unreadable } = useDoc();
  const [stage, setStage] = useState<"idle" | "reading" | "sorting">("idle");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [over, setOver] = useState(false);
  const [waiting, setWaiting] = useState<(() => void) | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const busy = stage !== "idle";

  /** Opening a CV replaces the saved one, so a real one is never lost without asking. */
  function guard(go: () => void) {
    if (doc && doc.origin !== "sample") setWaiting(() => go);
    else go();
  }

  function leaveWith(open: () => void) {
    open();
    router.push("/editor");
  }

  async function load(file: File) {
    const controller = new AbortController();
    request.current = controller;
    setProblem(null);
    setStage("reading");
    try {
      const { extractText } = await import("@/lib/import");
      const text = await extractText(file);
      if (controller.signal.aborted) return;
      setStage("sorting");
      const cv = await importCv({ text, lang }, controller.signal);
      if (controller.signal.aborted) return;
      leaveWith(() => store.open(newDoc({ origin: "file", cv, file: text })));
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = (error as { code?: unknown }).code;
      const known = typeof code === "string" && code in t.importErrors;
      setProblem(known ? { kind: "file", code: code as ImportCode } : { kind: "api", code: failureOf(error) });
      setStage("idle");
    }
  }

  function cancel() {
    request.current?.abort();
    setStage("idle");
  }

  useEffect(() => () => request.current?.abort(), []);

  function drop(event: React.DragEvent) {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file && !busy) guard(() => void load(file));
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
            {doc ? (
              <Link className="btn btn-line hero-resume" href="/editor">
                {name ? t.home.resumeOf(name) : t.home.resume}
              </Link>
            ) : null}
            {unreadable ? <p className="hero-note" role="status">{t.home.unreadable}</p> : null}
          </div>

          <div className="desk">
            <div className={`paper drop ${over ? "is-over" : ""}`} aria-busy={busy}>
              <Axolotl className="drop-mascot" size={148} pose={busy ? "write" : over ? "think" : "wave"} />
              <div className="drop-lines" aria-hidden="true">
                <i /><i /><i /><i />
              </div>
              {busy ? (
                <>
                  <p className="drop-title" role="status">{stage === "reading" ? t.home.reading : t.home.sorting}</p>
                  <span className="scribble" aria-hidden="true" />
                  <button type="button" className="btn btn-plain" onClick={cancel}>{t.cancel}</button>
                </>
              ) : (
                <>
                  <p className="drop-title">{t.home.drop}</p>
                  <button type="button" className="btn btn-main btn-big" onClick={() => picker.current?.click()}>
                    {t.home.choose}
                  </button>
                  <p className="drop-hint">{t.home.dropHint}</p>
                </>
              )}
              <input
                ref={picker}
                type="file"
                hidden
                aria-label={t.home.choose}
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) guard(() => void load(file));
                }}
              />
              {problem ? (
                <div className="problem" role="alert">
                  <p>{problem.kind === "file" ? t.importErrors[problem.code] : t.apiErrors[problem.code]}</p>
                  {isLimit(problem.code) ? <p>{t.importLimitHelp}</p> : null}
                </div>
              ) : null}
            </div>
            <div className="other-ways">
              <button type="button" className="btn btn-line" disabled={busy} onClick={() => guard(() => leaveWith(() => openScratch(store, lang)))}>
                {t.home.scratch}
              </button>
              <button type="button" className="btn btn-line" disabled={busy} onClick={() => guard(() => leaveWith(() => store.open(sampleDoc(lang))))}>
                {t.home.sample}
              </button>
            </div>
            <p className="privacy">{t.home.privacy}</p>
          </div>
        </section>

        <section className="how" aria-labelledby="how">
          <h2 id="how">{t.home.how}</h2>
          <ol>
            <li className="how-say">
              <h3>{t.home.youSay}</h3>
              <p className="note">{t.home.youSayText}</p>
            </li>
            <li className="how-write">
              <h3>{t.home.heWrites}</h3>
              <div className="slip">
                <p><span>{t.proposal.before}</span><del>{t.home.beforeLine}</del></p>
                <p><span>{t.proposal.after}</span><ins>{t.home.afterLine}</ins></p>
              </div>
            </li>
            <li className="how-decide">
              <h3>{t.home.youDecide}</h3>
              <p>{t.home.youDecideText}</p>
            </li>
          </ol>
        </section>
      </main>

      <footer className="home-foot">
        <a href="https://simonjobs.com.mx" rel="noopener noreferrer">{t.madeBy}</a>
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
