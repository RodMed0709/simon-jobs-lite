"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Flag } from "@/lib/cv/contracts";
import { pendingProposals } from "@/lib/state/chat";
import { touchedBlocks } from "@/lib/state/preview";
import type { Doc } from "@/lib/state/doc";
import { store } from "@/lib/state/store";
import { findUnsupported } from "@/lib/verify";
import { Axolotl } from "../brand/axolotl";
import { LangSwitch, Wordmark } from "../chrome";
import { Dialog } from "../dialog";
import { useDoc, useUi } from "../hooks";
import { Icon } from "../icons";
import { Chat, type About, type ChatHandle } from "./chat";
import { Progress } from "./progress";
import { Sheet } from "./sheet";
import { Toolbar, type Panel } from "./toolbar";

export function Editor() {
  const { doc, status, synced } = useDoc();
  const { t } = useUi();
  const router = useRouter();
  const [erasing, setErasing] = useState(false);
  /** The download button lives in the header but belongs to the open CV. */
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  // iOS draws the keyboard over the page: follow the part that is really visible.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => {
      if (view.scale !== 1) return;
      document.documentElement.style.setProperty("--viewport", `${view.height}px`);
      window.scrollTo(0, 0);
    };
    view.addEventListener("resize", fit);
    return () => {
      view.removeEventListener("resize", fit);
      document.documentElement.style.removeProperty("--viewport");
    };
  }, []);

  return (
    <div className="editor">
      <a className="skip" href="#cv">{t.skip}</a>
      <header className="editor-top">
        <Wordmark />
        {doc?.origin === "sample" ? (
          <p className="sample-note">
            <span>{t.editor.sampleNote}</span> <Link href="/">{t.editor.useMine}</Link>
          </p>
        ) : null}
        <LangSwitch />
        {doc ? (
          <button type="button" className="erase" onClick={() => setErasing(true)} aria-label={t.editor.erase}>
            <Icon name="trash" />
            <span>{t.editor.erase}</span>
          </button>
        ) : null}
        <div className="top-slot" ref={setSlot} />
      </header>

      {doc ? (
        <Desk key={`${doc.id}-${synced}`} doc={doc} slot={slot} />
      ) : (
        <main id="cv" className="nothing">
          <Axolotl size={120} pose={status === "loading" ? "write" : "think"} />
          <p role="status">{status === "loading" ? t.editor.opening : t.editor.none}</p>
          {status === "empty" ? <Link className="btn btn-main btn-big" href="/">{t.editor.goHome}</Link> : null}
        </main>
      )}

      {erasing ? (
        <Dialog
          title={t.editor.eraseTitle}
          onClose={() => setErasing(false)}
          actions={[
            { label: t.cancel, onClick: () => setErasing(false) },
            {
              label: t.editor.eraseGo,
              tone: "danger",
              onClick: () => {
                setErasing(false);
                store.erase();
                router.push("/");
              },
            },
          ]}
        >
          <p>{t.editor.eraseText}</p>
        </Dialog>
      ) : null}
    </div>
  );
}

function Desk({ doc, slot }: { doc: Doc; slot: HTMLElement | null }) {
  const state = useDoc();
  const { t } = useUi();
  const [tab, setTab] = useState<"chat" | "cv">("chat");
  const [translating, setTranslating] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const chat = useRef<ChatHandle>(null);
  const [about, setAbout] = useState<About | null>(null);
  const [talkingAbout, setTalkingAbout] = useState<string | null>(null);
  const [cheering, setCheering] = useState(false);
  const pane = useRef<HTMLDivElement>(null);

  const flags = useMemo<Flag[]>(() => findUnsupported(doc.cv, doc.sources), [doc.cv, doc.sources]);
  const proposed = useMemo(
    () => pendingProposals(doc.messages).flatMap((part) => touchedBlocks(part.input.operations)),
    [doc.messages],
  );

  useEffect(() => {
    if (!cheering) return;
    const timer = setTimeout(() => setCheering(false), 2600);
    return () => clearTimeout(timer);
  }, [cheering]);

  const { removed } = state;
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(store.dismissRemoved, 9000);
    return () => clearTimeout(timer);
  }, [removed]);

  // One the axolotl on the page, wherever the talk is.
  const helper = useMemo(() => {
    if (cheering && state.changed[0]) return { block: state.changed[0], pose: "cheer" as const };
    if (talkingAbout) return { block: talkingAbout, pose: "think" as const };
    if (about) return { block: about.block, pose: "wave" as const };
    if (proposed[0]) return { block: proposed[0], pose: "point" as const };
    return null;
  }, [about, cheering, proposed, state.changed, talkingAbout]);

  function reveal(selector: string) {
    requestAnimationFrame(() => {
      const target = pane.current?.querySelector(selector);
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    });
  }

  function showFlags() {
    setTab("cv");
    reveal("[data-flag]");
  }

  // Undo works anywhere except inside a field, which has its own.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const inField = event.target instanceof HTMLElement && event.target.closest("textarea, input, dialog");
      if (inField || translating || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) store.undo();
      else if (key === "y" || (key === "z" && event.shiftKey)) store.redo();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [translating]);

  return (
    <>
      <main className="desk-grid" data-tab={tab}>
        <Chat
          ref={chat}
          doc={doc}
          t={t}
          locked={translating}
          onSee={(blocks) => {
            if (blocks[0]) reveal(blocks.map((block) => `[data-block="${CSS.escape(block)}"]`).join(","));
          }}
          onOpenSheet={() => setTab("cv")}
          about={about}
          onAbout={setAbout}
          onTalkingAbout={setTalkingAbout}
          cheering={cheering}
          onAccepted={() => setCheering(true)}
        />
        <div className="mat" ref={pane} id="cv" tabIndex={-1}>
          <Toolbar
            doc={doc}
            state={state}
            t={t}
            flags={flags}
            translating={translating}
            setTranslating={setTranslating}
            showFlags={showFlags}
            panel={panel}
            setPanel={(next) => {
              // On a phone its notices and questions are on the CV tab.
              if (next) setTab("cv");
              setPanel(next);
            }}
            slot={slot}
          />
          <Progress cv={doc.cv} t={t} toCheck={flags.length} onCheck={showFlags} />
          <p className="mat-help">{t.sheet.help}</p>
          <div inert={translating} className={translating ? "is-waiting" : ""}>
            <Sheet
              cv={doc.cv}
              style={doc.style}
              accent={doc.accent}
              t={t}
              flags={flags}
              proposed={proposed}
              changed={state.changed}
              helper={helper}
              onAsk={(block, name) => {
                setAbout({ block, name });
                setTab("chat");
              }}
              onPolish={(block, name) => {
                setTab("chat");
                chat.current?.polish({ block, name });
              }}
            />
          </div>
        </div>
      </main>
      <div className="toast-place" role="status">
        {removed ? (
          <p className="toast" key={removed}>
            {t.sheet.removed}
            <span aria-hidden="true">·</span>
            <button type="button" className="link" disabled={translating} onClick={store.undo}>{t.sheet.undo}</button>
          </p>
        ) : null}
      </div>
      <nav className="bar" aria-label={t.sheet.label}>
        {(["chat", "cv"] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name && panel !== "style"}
            onClick={() => {
              setPanel(null);
              setTab(name);
            }}
          >
            <Icon name={name === "chat" ? "chat" : "page"} size={22} />
            {name === "chat" ? t.editor.chatTab : t.editor.cvTab}
            {name === "cv" && flags.length > 0 ? <b aria-label={t.editor.toCheck(flags.length)}>{flags.length}</b> : null}
          </button>
        ))}
        <button
          type="button"
          aria-expanded={panel === "style"}
          aria-controls="styles"
          onClick={() => {
            setTab("cv");
            setPanel(panel === "style" ? null : "style");
          }}
        >
          <Icon name="spark" size={22} />
          {t.sheet.style}
        </button>
      </nav>
    </>
  );
}
