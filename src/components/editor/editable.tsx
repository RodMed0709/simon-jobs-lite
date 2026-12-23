"use client";

import { createContext, Fragment, use, useEffect, useRef, useState, type ReactNode } from "react";
import type { Flag } from "@/lib/cv/contracts";
import type { Marks, Range } from "@/lib/state/marks";
import { getAt } from "@/lib/state/paths";
import { store } from "@/lib/state/store";

type Props = {
  path: string;
  value: string;
  /** Read by screen readers; also the hint while the field is empty. */
  label: string;
  hint?: string;
  max: number;
  flags?: Flag[];
  className?: string;
  /** Enter adds a line break instead of leaving the field. */
  multiline?: boolean;
  /** Stores the text some other way than as is. */
  parse?: (text: string) => string | string[];
  /** Saves it some other way than writing at `path`. */
  onSave?: (text: string) => void;
  /** One entry of a list: Enter opens the next one and leaving it blank removes it. */
  listItem?: boolean;
};

/** The words that just changed, for the fields to put the marker on. */
export const JustChanged = createContext<Marks>({});

/** The marker goes on the copy under the field, so the text itself stays clean. */
function withMarker(text: string, start: number, ranges: Range[]): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const [from, to] of ranges.map((range) => range.map((edge) => Math.min(text.length, Math.max(0, edge - start))))) {
    if (to <= from) continue;
    out.push(text.slice(at, from), <mark key={from} className="just-changed">{text.slice(from, to)}</mark>);
    at = to;
  }
  return [...out, text.slice(at)];
}

/** Splits the text around the facts nobody backed, so they can be marked. */
function split(text: string, values: string[]): { text: string; marked: boolean }[] {
  const out: { text: string; marked: boolean }[] = [];
  let rest = text;
  while (rest) {
    const next = values
      .map((value) => ({ value, at: rest.indexOf(value) }))
      .filter(({ value, at }) => value && at >= 0)
      .sort((a, b) => a.at - b.at || b.value.length - a.value.length)[0];
    if (!next) break;
    if (next.at > 0) out.push({ text: rest.slice(0, next.at), marked: false });
    out.push({ text: next.value, marked: true });
    rest = rest.slice(next.at + next.value.length);
  }
  if (rest) out.push({ text: rest, marked: false });
  return out;
}

export function focusField(path: string) {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-path^="${CSS.escape(path)}"]`)?.focus());
}

/**
 * Text on the page that is also a field. The copy underneath gives it its size and carries the marks;
 * the textarea on top is what people use.
 */
export function Editable({ path, value, label, hint, max, flags = [], className = "", multiline, parse, onSave, listItem }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  const marks = flags.map((flag) => flag.value);
  const pieces = split(shown, marks);
  const marked = pieces.some((piece) => piece.marked);
  const fresh = use(JustChanged)[path];
  // While somebody types, the positions no longer hold.
  const marker = draft === null && fresh ? fresh : [];
  const starts = pieces.map((_, i) => pieces.slice(0, i).reduce((sum, piece) => sum + piece.text.length, 0));
  const input = useRef<HTMLTextAreaElement>(null);

  function save(text: string | null) {
    if (text === null) return;
    const clean = text.trim();
    if (onSave) onSave(clean);
    else store.edit(path, parse ? parse(clean) : clean);
    setDraft(null);
  }

  // Closing or reloading the page does not fire blur.
  useEffect(() => {
    if (draft === null) return;
    const keep = () => (onSave ? onSave(draft.trim()) : store.edit(path, parse ? parse(draft.trim()) : draft.trim()));
    window.addEventListener("pagehide", keep);
    return () => window.removeEventListener("pagehide", keep);
  }, [draft, onSave, parse, path]);

  function openNext() {
    const cut = path.lastIndexOf(".");
    const list = path.slice(0, cut);
    const index = Number(path.slice(cut + 1));
    save(draft);
    if (store.addLine(list, index)) focusField(`${list}.${index + 1}`);
  }

  return (
    <span className={`field ${marked ? "has-marks" : ""} ${shown ? "" : "is-blank"} ${className}`}>
      <span className="field-copy" aria-hidden="true">
        {shown
          ? pieces.map((piece, i) => {
              const text = withMarker(piece.text, starts[i], marker);
              return piece.marked ? <mark key={i}>{text}</mark> : <Fragment key={i}>{text}</Fragment>;
            })
          : (hint ?? label)}
        {"\u200b"}
      </span>
      <textarea
        ref={input}
        rows={1}
        data-path={path}
        aria-label={label}
        aria-describedby={flags.length > 0 ? flags.map((flag) => `flag-${flag.id}`).join(" ") : undefined}
        placeholder={hint ?? label}
        maxLength={max}
        spellCheck
        value={shown}
        onChange={(event) => setDraft(multiline ? event.target.value : event.target.value.replace(/\s*\n\s*/g, " "))}
        onBlur={() => {
          save(draft);
          if (listItem && getAt(store.get().doc!.cv, path) === "") store.removeLine(path);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") {
            // Back to what it said, without leaving the field.
            setDraft(null);
          } else if (event.key === "Enter" && !(multiline && !event.ctrlKey && !event.metaKey)) {
            event.preventDefault();
            if (listItem && shown.trim()) openNext();
            else input.current?.blur();
          } else if (event.key === "Backspace" && listItem && shown === "") {
            event.preventDefault();
            input.current?.blur();
          }
        }}
      />
    </span>
  );
}
