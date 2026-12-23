/** A press that has to be held to count: what the erase buttons do with a pointer or a key, without the drawing. */

/** Long enough not to happen by accident, short enough not to feel broken. */
export const HOLD_MS = 700;
/** For what Undo cannot bring back. */
export const HOLD_LONG_MS = 1200;
/** A shorter press is a click or a tap, not a hold that somebody gave up on. */
export const TAP_MS = 300;

type Options = {
  ms: number;
  /** The button starts or stops filling up. */
  onHolding: (holding: boolean) => void;
  onFull: () => void;
  /** A click, a tap, or a press from a screen reader: it asks instead. */
  onTap: () => void;
};

export function createHold({ ms, onHolding, onFull, onTap }: Options) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let since = 0;

  function stop(): boolean {
    if (timer === undefined) return false;
    clearTimeout(timer);
    timer = undefined;
    onHolding(false);
    return true;
  }

  return {
    press() {
      if (timer !== undefined) return;
      since = Date.now();
      timer = setTimeout(() => {
        stop();
        onFull();
      }, ms);
      onHolding(true);
    },
    /** Let go on the button. After it filled up there is nothing left to do. */
    release() {
      if (stop() && Date.now() - since < TAP_MS) onTap();
    },
    /** The pointer left, the page scrolled, focus went away or Escape. */
    cancel: () => void stop(),
  };
}
