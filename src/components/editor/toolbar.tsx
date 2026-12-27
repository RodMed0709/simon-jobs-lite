"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import type { Dictionary } from "@/i18n";
import { track } from "@/lib/analytics";
import type { Flag } from "@/lib/cv/contracts";
import type { Doc } from "@/lib/state/doc";
import { store, type State } from "@/lib/state/store";
import { LimitDialog, SimonJobsLine } from "../account/simon-jobs";
import { Dialog } from "../dialog";
import { Icon } from "../icons";
import { LangSelect } from "../lang-select";
import { DownloadMenu } from "./download-menu";
import { StylePicker } from "./style-picker";
import { useCvFiles } from "./use-cv-files";

type Props = {
  doc: Doc;
  state: State;
  t: Dictionary;
  flags: Flag[];
  translating: boolean;
  setTranslating: (value: boolean) => void;
  showFlags: () => void;
  onDownloaded: () => void;
  onResume: () => void;
  onReceipt?: () => void;
  /** On a phone these open from the bottom bar and rise over it. */
  panel: Panel;
  setPanel: (panel: Panel) => void;
  /** Place in the header for the download button. */
  slot: HTMLElement | null;
};
export type Panel = "style" | "download" | null;

/** Undo, language and look of the CV, and the notices about its files. The layout places the two apart. */
export function Toolbar({ doc, state, t, flags, translating, setTranslating, showFlags, onDownloaded, onResume, onReceipt, panel, setPanel, slot }: Props) {
  const { notice, dismissNotice, preparing, spent, dismissSpent, translate, download } = useCvFiles({ doc, t, setTranslating, onDownloaded, onResume });
  const [asking, setAsking] = useState<"pdf" | "docx" | null>(null);

  const ask = (ext: "pdf" | "docx") => {
    track("download_click", { format: ext });
    if (panel === "download") setPanel(null);
    if (flags.length > 0) setAsking(ext);
    else void download(ext);
  };

  return (
    <>
      <div
        className="tools"
        onKeyDown={(event) => {
          if (event.key === "Escape") setPanel(null);
        }}
      >
        {panel ? <button type="button" className={`veil veil-${panel}`} aria-label={t.close} onClick={() => setPanel(null)} /> : null}
        <div className="tools-row">
          <div className="tool-pair">
            <button type="button" className="tool" disabled={state.past.length === 0 || translating} onClick={store.undo} aria-label={t.sheet.undo} title={t.sheet.undo}>
              <Icon name="undo" size={20} />
            </button>
            <button type="button" className="tool" disabled={state.future.length === 0 || translating} onClick={store.redo} aria-label={t.sheet.redo} title={t.sheet.redo}>
              <Icon name="redo" size={20} />
            </button>
          </div>

          <div className="choice">
            <span aria-hidden="true">{t.sheet.cvLang}</span>
            <LangSelect className="cv-lang" label={t.sheet.cvLang} value={doc.cv.lang} onChange={(lang) => void translate(lang)} disabled={translating} />
          </div>

          <StylePicker doc={doc} t={t} open={panel === "style"} />
        </div>

        {slot
          ? createPortal(
              <DownloadMenu
                t={t}
                open={panel === "download"}
                disabled={preparing || translating}
                onToggle={() => setPanel(panel === "download" ? null : "download")}
                onPick={ask}
                onReceipt={onReceipt && (() => {
                  setPanel(null);
                  onReceipt();
                })}
              />,
              slot,
            )
          : null}

      </div>
      <div className="notices" role="status">
        {translating ? <p className="notice">{t.sheet.translating}</p> : preparing ? <p className="notice">{t.sheet.preparing}</p> : null}
        {notice && !translating && !preparing ? (
          <p className={`notice ${notice.bad ? "notice-bad" : notice.text ? "" : "notice-quiet"}`}>
            <span className="notice-text">
              {notice.text} {notice.file ? t.account.notStarted : null}
              {notice.next ? <SimonJobsLine t={t} /> : null}
            </span>
            {notice.file ? <a className="btn btn-small btn-plain" href={notice.file.url} download={notice.file.name}>{t.account.getFile}</a> : null}
            {notice.offerWord ? (
              <button type="button" className="btn btn-small btn-plain" onClick={() => void download("docx")}>{t.sheet.getWord}</button>
            ) : null}
            <button type="button" className="tool" aria-label={t.close} onClick={dismissNotice}><Icon name="cross" size={16} /></button>
          </p>
        ) : null}
        {state.saving === "failed" ? <p className="notice notice-bad">{t.editor.notSaved}</p> : null}
      </div>

      {spent ? <LimitDialog t={t} onClose={dismissSpent} /> : null}
      {asking ? (
        <Dialog
          title={t.pending.title(flags.length)}
          onClose={() => setAsking(null)}
          actions={[
            {
              label: t.pending.review,
              tone: "main",
              onClick: () => {
                setAsking(null);
                showFlags();
              },
            },
            {
              label: t.pending.go,
              onClick: () => {
                setAsking(null);
                void download(asking);
              },
            },
          ]}
        >
          <p>{t.pending.text}</p>
          <ul className="pending-list">
            {flags.map((flag) => <li key={flag.id}>{flag.value}</li>)}
          </ul>
        </Dialog>
      ) : null}
    </>
  );
}
