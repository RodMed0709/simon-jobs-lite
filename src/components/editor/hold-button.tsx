import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Dictionary } from "@/i18n";
import { createHold, HOLD_MS } from "@/lib/state/hold";
import { Dialog } from "../dialog";

type Props = {
  t: Dictionary;
  /** What it erases, for screen readers and for the question. */
  label: string;
  className: string;
  onErase: () => void;
  ms?: number;
  /** The question for a click, a tap or a screen reader, when the usual one falls short. */
  ask?: { title: string; text: string; go: string };
  children: ReactNode;
};

const isPress = (event: KeyboardEvent) => event.key === "Enter" || event.key === " ";

/** A button that erases: it fills up with red while it is held and acts once full. A plain click asks first. */
export function HoldButton({ t, label, className, onErase, ms = HOLD_MS, ask, children }: Props) {
  const [holding, setHolding] = useState(false);
  const [asking, setAsking] = useState(false);
  const hint = useId();
  const latest = useRef(onErase);
  const button = useRef<HTMLButtonElement>(null);
  const hold = useRef<ReturnType<typeof createHold>>(null);
  useEffect(() => {
    latest.current = onErase;
  });
  useEffect(() => {
    const target = button.current;
    const made = createHold({
      ms,
      onHolding: setHolding,
      onFull: () => {
        // The finger is still down, and what it erased is gone: without this, lifting it would tap whatever took its place.
        target?.addEventListener("touchend", (event) => event.preventDefault(), { once: true, passive: false });
        latest.current();
      },
    });
    hold.current = made;
    return made.cancel;
  }, [ms]);
  /** The question waits for the click: opened before, that same click would land on its answer. */
  const tapped = useRef(false);
  const cancel = () => hold.current?.cancel();

  /** A finger keeps sending its events here after it slides off. */
  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) cancel();
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`hold ${holding ? "is-holding" : ""} ${className}`}
        style={{ "--hold": `${ms}ms` } as CSSProperties}
        aria-label={label}
        aria-describedby={hint}
        title={`${label}. ${t.hold.hint}`}
        onPointerDown={(event) => {
          if (event.button === 0) hold.current?.press();
        }}
        onPointerMove={onPointerMove}
        onPointerUp={() => {
          tapped.current = Boolean(hold.current?.release());
        }}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key === "Escape") cancel();
          if (!isPress(event)) return;
          event.preventDefault();
          if (!event.repeat) hold.current?.press();
        }}
        onKeyUp={(event) => {
          if (!isPress(event)) return;
          event.preventDefault();
          if (hold.current?.release()) setAsking(true);
        }}
        onBlur={cancel}
        // A screen reader or a voice command clicks without a pointer.
        onClick={(event) => {
          if (tapped.current || event.detail === 0) setAsking(true);
          tapped.current = false;
        }}
      >
        {children}
        <span className="hold-fill" aria-hidden="true">{children}</span>
      </button>
      <span id={hint} hidden>{t.hold.describe}</span>
      {/* Out of the page, so it does not take the letter and colours of the CV. */}
      {asking ? createPortal(
        <Dialog
          title={ask?.title ?? t.hold.ask(label)}
          onClose={() => setAsking(false)}
          actions={[
            { label: t.cancel, onClick: () => setAsking(false) },
            {
              label: ask?.go ?? t.hold.go,
              tone: "danger",
              onClick: () => {
                setAsking(false);
                onErase();
              },
            },
          ]}
        >
          <p>{ask?.text ?? t.hold.text}</p>
          <p className="hold-tip">{t.hold.tip}</p>
        </Dialog>,
        document.body,
      ) : null}
    </>
  );
}
