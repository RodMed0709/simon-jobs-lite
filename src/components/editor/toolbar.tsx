"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import type { Dictionary } from "@/i18n";
import type { Flag } from "@/lib/cv/contracts";
import type { Lang } from "@/lib/cv/schema";
import { cvAccents, cvStyles, usesAccent } from "@/lib/export/styles";
import { translateCv } from "@/lib/state/api";
import { failureOf, isLimit } from "@/lib/state/chat";
import type { Doc } from "@/lib/state/doc";
import { store, type State } from "@/lib/state/store";
import { Dialog } from "../dialog";
import { Icon } from "../icons";
import { Miniature } from "./miniature";

type Props = {
  doc: Doc;
  state: State;
  t: Dictionary;
  flags: Flag[];
  translating: boolean;
  setTranslating: (value: boolean) => void;
  showFlags: () => void;
  /** On a phone these open from the bottom bar and rise over it. */
  panel: Panel;
  setPanel: (panel: Panel) => void;
  /** Place in the header for the download button. */
  slot: HTMLElement | null;
};
export type Panel = "style" | "download" | null;

export function Toolbar({ doc, state, t, flags, translating, setTranslating, showFlags, panel, setPanel, slot }: Props) {
  const [notice, setNotice] = useState<{ text: string; bad: boolean; offerWord?: boolean } | null>(null);
  const [asking, setAsking] = useState<"pdf" | "docx" | null>(null);
  const [preparing, setPreparing] = useState(false);

  async function translate(to: Lang) {
    const { cv } = doc;
    if (to === cv.lang) return;
    setNotice(null);
    const blank = !cv.summary && !cv.person.headline && [cv.experience, cv.education, cv.certifications, cv.skills, cv.languages].every((l) => l.length === 0);
    if (blank) return store.setCvLang(to);
    setTranslating(true);
    try {
      const { cv: translated, kept } = await translateCv({ cv, to });
      // Erased or replaced while the answer was on its way.
      if (store.get().doc?.id !== doc.id) return;
      store.replaceCv(translated);
      setNotice({ text: kept > 0 ? `${t.sheet.translated} ${t.sheet.kept(kept)}` : t.sheet.translated, bad: false });
    } catch (error) {
      const failure = failureOf(error);
      setNotice({ text: `${t.apiErrors[failure]}${isLimit(failure) ? ` ${t.limitHelp}` : ""}`, bad: true });
    } finally {
      setTranslating(false);
    }
  }

  async function download(ext: "pdf" | "docx") {
    setAsking(null);
    setNotice(null);
    setPreparing(true);
    const exporter = await import("@/lib/export").catch(() => null);
    try {
      if (!exporter) throw new Error("The exporter did not load");
      // Read again: the click that got here may have just saved a field.
      const { cv, style, accent } = store.get().doc!;
      const { cvToDocx, cvToPdf, fileName } = exporter;
      const url = URL.createObjectURL(await (ext === "pdf" ? cvToPdf(cv, style, accent) : cvToDocx(cv, style, accent)));
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName(cv, ext);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      if (ext === "pdf" && exporter && error instanceof exporter.ExportError && error.code === "unsupported_characters") {
        setNotice({ text: t.sheet.unsupportedLetters([...error.characters].slice(0, 12).join(" ")), bad: true, offerWord: true });
      } else {
        setNotice({ text: t.sheet.downloadFailed, bad: true });
      }
    } finally {
      setPreparing(false);
    }
  }

  const ask = (ext: "pdf" | "docx") => {
    if (panel === "download") setPanel(null);
    if (flags.length > 0) setAsking(ext);
    else void download(ext);
  };

  return (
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

        <div id="styles" className={`styles ${panel === "style" ? "is-open" : ""}`} role="group" aria-label={t.sheet.style}>
          {cvStyles.map((style) => (
            <button key={style} type="button" className="style" aria-pressed={doc.style === style} onClick={() => store.setStyle(style)}>
              <Miniature cv={doc.cv} style={style} accent={doc.accent} />
              {t.sheet.styles[style]}
            </button>
          ))}
          {usesAccent(doc.style) ? (
            <div className="accents" role="group" aria-label={t.sheet.accent}>
              {cvAccents.map((accent, i) => (
                <button
                  key={accent}
                  type="button"
                  aria-pressed={doc.accent === accent}
                  aria-label={t.sheet.accents[i]}
                  title={t.sheet.accents[i]}
                  style={{ background: accent }}
                  onClick={() => store.setAccent(accent)}
                >
                  {doc.accent === accent ? <Icon name="check" /> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <Choice
          label={t.sheet.cvLang}
          value={doc.cv.lang}
          options={[["es", t.sheet.es], ["en", t.sheet.en]]}
          onChange={(lang) => void translate(lang)}
          disabled={translating}
        />
      </div>

      {slot
        ? createPortal(
            <div className="downloads">
              <button
                type="button"
                className="btn btn-main"
                aria-expanded={panel === "download"}
                aria-controls="downloads"
                disabled={preparing || translating}
                onClick={() => setPanel(panel === "download" ? null : "download")}
              >
                <Icon name="download" size={18} />
                <span>{t.sheet.download}</span>
              </button>
              {panel === "download" ? (
                <div id="downloads" className="download-menu" role="group" aria-label={t.sheet.download}>
                  <button type="button" className="btn btn-plain" autoFocus onClick={() => ask("pdf")}>{t.sheet.pdf}</button>
                  <button type="button" className="btn btn-plain" onClick={() => ask("docx")}>{t.sheet.word}</button>
                </div>
              ) : null}
            </div>,
            slot,
          )
        : null}

      <div role="status">
        {translating ? <p className="notice">{t.sheet.translating}</p> : preparing ? <p className="notice">{t.sheet.preparing}</p> : null}
        {notice && !translating && !preparing ? (
          <p className={`notice ${notice.bad ? "notice-bad" : ""}`}>
            <span>{notice.text}</span>
            {notice.offerWord ? (
              <button type="button" className="btn btn-small btn-plain" onClick={() => void download("docx")}>{t.sheet.getWord}</button>
            ) : null}
            <button type="button" className="tool" aria-label={t.close} onClick={() => setNotice(null)}><Icon name="cross" size={16} /></button>
          </p>
        ) : null}
        {state.saving === "failed" ? <p className="notice notice-bad">{t.editor.notSaved}</p> : null}
      </div>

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
            { label: t.pending.go, onClick: () => void download(asking) },
          ]}
        >
          <p>{t.pending.text}</p>
          <ul className="pending-list">
            {flags.map((flag) => <li key={flag.id}>{flag.value}</li>)}
          </ul>
        </Dialog>
      ) : null}
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onChange, disabled }: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      <span aria-hidden="true">{label}</span>
      {options.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={value === key} disabled={disabled} onClick={() => onChange(key)}>
          {name}
        </button>
      ))}
    </div>
  );
}
