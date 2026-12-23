import { useState } from "react";
import type { Dictionary } from "@/i18n";
import { Icon } from "../icons";

/** The box to write in. */
export function Composer({ focused, t, busy, locked, onSend, onStop }: {
  /** Opened by asking about a block: the person is about to write. */
  focused: boolean;
  t: Dictionary;
  busy: boolean;
  locked: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const [text, setText] = useState("");

  function submit() {
    if (!text.trim() || busy || locked) return;
    onSend(text.trim());
    setText("");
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
          id="say"
          rows={1}
          autoFocus={focused}
          value={text}
          maxLength={6000}
          placeholder={t.chat.placeholder}
          onChange={(event) => setText(event.target.value)}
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
