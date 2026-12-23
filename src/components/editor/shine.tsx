import { useId, useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n";
import { getAt } from "@/lib/state/paths";
import type { Shine } from "@/lib/state/shine";
import { store } from "@/lib/state/store";
import { Icon } from "../icons";
import { focusField } from "./editable";

/** What a line needs to be written well. The work happens in the talk; this is its face on the page. */
export type ShineKit = {
  shine: Shine | null;
  /** The pencil is answering something. */
  busy: boolean;
  /** Asks for the line at `path`. `answer` is what the person replied to a question about it. */
  onShine: (path: string, text: string, answer?: string) => void;
  onDecide: (shine: Shine & { stage: "ready" }, decision: "accepted" | "rejected") => void;
  onDismiss: (shine: Shine) => void;
};

/** Next to the line in use: it writes well what was jotted down. */
export function ShineButton({ t, path, name, kit }: { t: Dictionary; path: string; name: string; kit: ShineKit }) {
  return (
    <button
      type="button"
      className="shine-go"
      aria-label={t.shine.goOf(name)}
      title={t.shine.about}
      disabled={kit.busy}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        // What is still being typed is saved first. A blank line goes away, and there is nothing to write.
        event.currentTarget.focus();
        const text = store.get().doc && getAt(store.get().doc!.cv, path);
        if (typeof text === "string" && text) kit.onShine(path, text);
        else focusField(path);
      }}
    >
      <Icon name="wand" size={16} />
      {t.shine.go}
    </button>
  );
}

/** The new version in the place of the line, or the question it needs answered first. */
export function ShineLine({ t, shine, kit }: { t: Dictionary; shine: Shine; kit: ShineKit }) {
  const [answer, setAnswer] = useState("");
  const field = useId();

  if (shine.stage === "writing") {
    return <p className="shine shine-wait" role="status"><span className="scribble" aria-hidden="true" />{t.shine.writing}</p>;
  }

  if (shine.stage === "ready") {
    const decide = (decision: "accepted" | "rejected") => {
      kit.onDecide(shine, decision);
      focusField(shine.path);
    };
    return (
      <div className="shine shine-ready" role="group" aria-label={t.shine.ready}>
        <p className="shine-new" role="status">{shine.written}</p>
        <p className="shine-old"><span>{t.shine.before}</span> {shine.text}</p>
        <div className="shine-actions">
          <button type="button" className="btn btn-small btn-main" onClick={() => decide("accepted")}>{t.shine.keep}</button>
          <button type="button" className="btn btn-small btn-plain" onClick={() => decide("rejected")}>{t.shine.back}</button>
        </div>
      </div>
    );
  }

  const close = (
    <button
      type="button"
      className="btn btn-small btn-plain"
      onClick={() => {
        kit.onDismiss(shine);
        focusField(shine.path);
      }}
    >
      {t.shine.leave}
    </button>
  );
  if (shine.stage === "failed") {
    return (
      <div className="shine">
        <p role="status">{t.shine.failed}</p>
        <div className="shine-actions">
          <button type="button" className="btn btn-small btn-main" disabled={kit.busy} onClick={() => kit.onShine(shine.path, shine.text)}>{t.retry}</button>
          {close}
        </div>
      </div>
    );
  }

  function reply(event: FormEvent) {
    event.preventDefault();
    if (answer.trim()) kit.onShine(shine.path, shine.text, answer.trim());
  }
  return (
    <form className="shine" onSubmit={reply}>
      <label htmlFor={field} role="status">{shine.question}</label>
      <input id={field} type="text" value={answer} maxLength={300} autoComplete="off" onChange={(event) => setAnswer(event.target.value)} />
      <div className="shine-actions">
        <button type="submit" className="btn btn-small btn-main" disabled={kit.busy || !answer.trim()}>{t.shine.send}</button>
        {close}
      </div>
    </form>
  );
}
