import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Dictionary } from "@/i18n";
import { Pencil } from "../brand/pencil";

/** Quiet time before each example, in milliseconds. */
const PAUSE = 5000;
const LETTER = 35;
const HOLD = 7000;
/** Then the pencil leaves the person alone until the page is opened again. */
const TURNS = 6;

const REDUCED = "(prefers-reduced-motion: reduce)";
const onMotion = (changed: () => void) => {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};
const onVisibility = (changed: () => void) => {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
};

/** The pencil writes an example request now and then. Pressing it leaves it in the box, without sending it. */
export function ExampleBubble({ t, examples, active, onUse }: { t: Dictionary; examples: string[]; active: boolean; onUse: (text: string) => void }) {
  const [turn, setTurn] = useState(0);
  /** Letters written so far; 0 is no bubble. */
  const [written, setWritten] = useState(0);
  /** Under the pointer or with the focus: it must not change now. */
  const [held, setHeld] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  const still = useSyncExternalStore(onMotion, () => window.matchMedia(REDUCED).matches, () => true);
  const seen = useSyncExternalStore(onVisibility, () => !document.hidden, () => false);

  const text = examples[turn % Math.max(1, examples.length)] ?? "";
  const running = active && seen && turn < TURNS && text !== "";
  const writing = written < text.length;

  useEffect(() => {
    if (!running) return;
    return () => {
      setWritten(0);
      setHeld(false);
    };
  }, [running]);

  useEffect(() => {
    if (!running) return;
    if (written === 0) {
      // On a phone the chat may be behind the other tab: wait for it.
      const timer = setInterval(() => place.current?.offsetParent && setWritten(still ? text.length : 1), PAUSE);
      return () => clearInterval(timer);
    }
    if (writing) {
      const timer = setTimeout(() => setWritten(still ? text.length : written + 1), LETTER);
      return () => clearTimeout(timer);
    }
    if (held || still) return;
    const timer = setTimeout(() => {
      setWritten(0);
      setTurn(turn + 1);
    }, HOLD);
    return () => clearTimeout(timer);
  }, [running, written, writing, held, still, turn, text]);

  return (
    <div ref={place} className="example-place">
      {running && written > 0 ? (
        <button
          type="button"
          className="example"
          aria-label={t.ideas.use(text)}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          onClick={() => {
            setTurn(turn + 1);
            onUse(text);
          }}
        >
          <Pencil size={32} pose={writing ? "write" : "idle"} />
          {/* The rest is there but unseen, so the words do not jump to another line. */}
          <span className="example-text" aria-hidden="true">{text.slice(0, written)}<span className="example-rest">{text.slice(written)}</span></span>
        </button>
      ) : null}
    </div>
  );
}
