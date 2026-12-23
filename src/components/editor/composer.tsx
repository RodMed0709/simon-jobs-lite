import { useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Dictionary } from "@/i18n";
import type { Ask } from "@/lib/advice/schema";
import { Icon } from "../icons";

export type ComposerHandle = {
  /** Leaves a sentence started, after whatever was there. `ask` goes with it while the person keeps its beginning. */
  draft: (text: string, ask?: Ask) => void;
  /** Leaves one of our examples ready to send. */
  example: (text: string) => void;
  clear: () => void;
  focus: () => void;
};

/** The box to write in. */
export function Composer({ ref, focused, hint, t, busy, locked, onWrite, onSend, onStop }: {
  ref: Ref<ComposerHandle>;
  /** Opened by asking about a block: the person is about to write. */
  focused: boolean;
  /** What to write, when it is about a block. */
  hint?: string;
  t: Dictionary;
  busy: boolean;
  locked: boolean;
  /** There is something in the box. */
  onWrite: () => void;
  /** Returns false to keep the text in the box. `ours`: an example sent as it was, so the person stated nothing. */
  onSend: (text: string, ask: Ask | undefined, ours: boolean) => boolean;
  onStop: () => void;
}) {
  const [text, setText] = useState("");
  const [started, setStarted] = useState<{ text: string; ask?: Ask; ours?: boolean } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  function fill(next: string) {
    setText(next);
    onWrite();
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(next.length, next.length);
    });
  }

  useImperativeHandle(ref, () => ({
    draft(begin, ask) {
      fill(ask || !text.trim() ? begin : `${text.trimEnd()}\n${begin}`);
      setStarted({ text: begin, ask });
    },
    example(whole) {
      fill(whole);
      setStarted({ text: whole, ours: true });
    },
    clear: () => setText(""),
    focus: () => field.current?.focus(),
  }));

  function submit() {
    if (!text.trim() || busy || locked) return;
    const ask = started && text.startsWith(started.text) ? started.ask : undefined;
    const ours = Boolean(started?.ours) && text.trim() === started?.text;
    if (onSend(text.trim(), ask, ours)) setText("");
  }

  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="composer-label" htmlFor="say">{t.chat.write}</label>
      <div className="composer-row">
      <div className="composer-grow" data-text={`${text} `}>
        <textarea
          ref={field}
          id="say"
          rows={1}
          autoFocus={focused}
          value={text}
          maxLength={6000}
          placeholder={hint ?? t.chat.placeholder}
          onChange={(event) => {
            setText(event.target.value);
            onWrite();
          }}
          onKeyDown={(event) => {
            // On a phone Enter is the only way to get a new line.
            const touch = window.matchMedia("(pointer: coarse)").matches;
            if (event.key === "Enter" && !event.shiftKey && !touch && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
        />
      </div>
      {busy ? (
        <button type="button" className="send" aria-label={t.chat.stop} title={t.chat.stop} onClick={onStop}><Icon name="stop" size={22} /></button>
      ) : (
        <button type="submit" className="send" aria-label={t.chat.send} title={t.chat.send} disabled={!text.trim() || locked}><Icon name="send" size={22} /></button>
      )}
      </div>
    </form>
  );
}
