import { useEffect, useMemo, useRef, useState } from "react";
import type { Flag } from "@/lib/cv/contracts";
import { pendingProposals } from "@/lib/state/chat";
import type { Doc } from "@/lib/state/doc";
import { getAt } from "@/lib/state/paths";
import { touchedBlocks } from "@/lib/state/preview";
import { receipt } from "@/lib/state/receipt";
import { shineOf } from "@/lib/state/shine";
import { store } from "@/lib/state/store";
import { findUnsupported } from "@/lib/verify";
import { Pencil } from "../brand/pencil";
import { useDoc, useUi } from "../hooks";
import { Chat, type ChatHandle } from "./chat";
import { flashText } from "./flash";
import { Outline } from "./outline";
import { Progress } from "./progress";
import { Receipt } from "./receipt";
import { Sheet } from "./sheet";
import { TabBar, type Tab } from "./tab-bar";
import { Toolbar, type Panel } from "./toolbar";
import type { About } from "./use-cv-chat";
import { placeOf } from "./use-section-on-screen";
import { useUndoKeys } from "./use-undo-keys";

/** What a job or an entry is called. */
const nameAt = (cv: Doc["cv"], path: string) => {
  const item = getAt(cv, path) as { role?: string; title?: string } | undefined;
  return item?.role || item?.title || "";
};

/** An open CV: the chat on one side, the page on the other, and what each has to know about the other. */
export function Desk({ doc, slot }: { doc: Doc; slot: HTMLElement | null }) {
  const state = useDoc();
  const { t } = useUi();
  const [tab, setTab] = useState<Tab>("chat");
  const [translating, setTranslating] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const chat = useRef<ChatHandle>(null);
  const [about, setAbout] = useState<About | null>(null);
  const [talkingAbout, setTalkingAbout] = useState<string | null>(null);
  const [cheering, setCheering] = useState(false);
  const [busy, setBusy] = useState(false);
  /** A question about a line that the person left without an answer. */
  const [dismissed, setDismissed] = useState<string | null>(null);
  const pane = useRef<HTMLDivElement>(null);
  /** Blocks accepted while a phone was showing the chat: the page opens there. */
  const unseen = useRef<string[]>([]);
  /** When the last file was downloaded, while the notice about it is up. */
  const [downloaded, setDownloaded] = useState<number | null>(null);

  const [showingReceipt, setShowingReceipt] = useState(false);
  const changes = useMemo(() => receipt(doc.messages, doc.undone), [doc.messages, doc.undone]);

  const flags = useMemo<Flag[]>(() => findUnsupported(doc.cv, doc.sources), [doc.cv, doc.sources]);
  const proposed = useMemo(
    () => pendingProposals(doc.messages).flatMap((part) => touchedBlocks(doc.cv, part.input.operations)),
    [doc.cv, doc.messages],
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

  useEffect(() => {
    if (!downloaded) return;
    const timer = setTimeout(() => setDownloaded(null), 9000);
    return () => clearTimeout(timer);
  }, [downloaded]);

  // One pencil on the page, wherever the talk is.
  const helper = useMemo(() => {
    if (cheering && state.changed[0]) return { block: state.changed[0], pose: "cheer" as const };
    if (talkingAbout) return { block: talkingAbout, pose: "think" as const };
    if (about) return { block: about.block, pose: "wave" as const };
    if (proposed[0]) return { block: proposed[0], pose: "point" as const };
    return null;
  }, [about, cheering, proposed, state.changed, talkingAbout]);

  const shine = useMemo(() => {
    const found = shineOf(doc.messages, doc.cv, busy);
    return found?.ask === dismissed ? null : found;
  }, [busy, dismissed, doc.cv, doc.messages]);

  function reveal(selector: string, place: "start" | "center" = "center") {
    requestAnimationFrame(() => {
      const target = pane.current?.querySelector(selector);
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Something taller than the pane is read from its start.
      const tall = target && pane.current && target.clientHeight > pane.current.clientHeight;
      target?.scrollIntoView({ block: tall ? "start" : place, behavior: calm ? "auto" : "smooth" });
    });
  }

  /** Brings the first of the blocks into view. `text` is what changed or was quoted in them, to be pointed out. */
  function revealBlocks(blocks: string[], text?: string) {
    // On a phone the page may have just come out of its tab.
    if (text !== undefined) requestAnimationFrame(() => pane.current && flashText(pane.current, blocks, text));
    else if (blocks[0]) reveal(blocks.map((block) => `[data-block="${CSS.escape(block)}"]`).join(","));
  }

  function showFlags() {
    setTab("cv");
    reveal("[data-flag]");
  }

  useUndoKeys(translating);

  return (
    <>
      <main className="desk-grid" data-tab={tab}>
        <Chat
          ref={chat}
          doc={doc}
          t={t}
          locked={translating}
          onSee={revealBlocks}
          onOpenSheet={() => setTab("cv")}
          about={about}
          onAbout={setAbout}
          onTalkingAbout={setTalkingAbout}
          onBusy={setBusy}
          cheering={cheering}
          onAccepted={(blocks) => {
            setCheering(true);
            unseen.current = blocks;
            revealBlocks(blocks);
          }}
        />
        <div className="work">
          <Toolbar
            doc={doc}
            state={state}
            t={t}
            flags={flags}
            translating={translating}
            setTranslating={setTranslating}
            showFlags={showFlags}
            onDownloaded={() => setDownloaded(Date.now())}
            onResume={() => setTab("cv")}
            onReceipt={changes.length > 0 ? () => setShowingReceipt(true) : undefined}
            panel={panel}
            setPanel={(next) => {
              // On a phone its notices and questions are on the CV tab.
              if (next) setTab("cv");
              setPanel(next);
            }}
            slot={slot}
          />
          <Outline cv={doc.cv} t={t} pane={pane} onGo={(ref) => reveal(placeOf(ref), "start")} />
          <div className="mat" ref={pane} id="cv" tabIndex={-1}>
            <div className="mat-top">
              <Progress cv={doc.cv} t={t} toCheck={flags.length} onCheck={showFlags} />
            </div>
            <div inert={translating} className={translating ? "is-waiting" : ""}>
              <Sheet
                cv={doc.cv}
                style={doc.style}
                accent={doc.accent}
                t={t}
                flags={flags}
                proposed={proposed}
                changed={state.changed}
                before={state.before}
                helper={helper}
                shine={{
                  shine,
                  busy: busy || translating,
                  onShine: (path, text, answer) => {
                    const [, block, id, line] = path.match(/^(.*?([^.]+))\.bullets\.(\d+)$/)!;
                    setDismissed(null);
                    chat.current?.shine({ block, name: nameAt(doc.cv, block) || t.fields.bullets }, { kind: "shine", id, line: Number(line), text, answer });
                  },
                  onDecide: ({ call }, decision) => chat.current?.decide(call, decision),
                  onDismiss: ({ ask }) => setDismissed(ask),
                }}
                onAsk={(block, name) => {
                  setAbout({ block, name });
                  setTab("chat");
                  requestAnimationFrame(() => chat.current?.focus());
                }}
                onPolish={(block, name, text) => {
                  setTab("chat");
                  chat.current?.polish({ block, name }, text);
                }}
              />
            </div>
          </div>
        </div>
      </main>
      <div className="toast-place" role="status">
        {removed ? (
          <p className="toast" key={removed}>
            {state.hid ? t.structure.hid : t.sheet.removed}
            <span aria-hidden="true">·</span>
            <button type="button" className="link" disabled={translating} onClick={store.undo}>{t.sheet.undo}</button>
          </p>
        ) : downloaded ? (
          <p className="toast" key={downloaded}>
            <Pencil size={40} pose="cheer" />
            {t.sheet.downloaded}
            {changes.length > 0 ? <button type="button" className="link" onClick={() => setShowingReceipt(true)}>{t.receipt.open}</button> : null}
          </p>
        ) : null}
      </div>
      {showingReceipt ? <Receipt lines={changes} toCheck={flags.length} t={t} onClose={() => setShowingReceipt(false)} /> : null}
      <TabBar
        t={t}
        tab={tab}
        panel={panel}
        toCheck={flags.length}
        onTab={(name) => {
          setPanel(null);
          setTab(name);
          if (name !== "cv") return;
          revealBlocks(unseen.current);
          unseen.current = [];
        }}
        onStyles={() => {
          setTab("cv");
          setPanel(panel === "style" ? null : "style");
        }}
      />
    </>
  );
}
