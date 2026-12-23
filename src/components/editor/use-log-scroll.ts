import { useCallback, useEffect, useRef } from "react";

/** This close to the end counts as being there. */
const NEAR = 60;

/**
 * Keeps the end of the talk in view unless the person scrolled up. A proposal that does not fit is shown from its
 * start, where it says what changes. `step` is anything that changes when there is something new.
 */
export function useLogScroll(step: readonly [messages: unknown, status: string, failure: unknown], opened: string | undefined) {
  const log = useRef<HTMLDivElement>(null);
  /** Where we left the talk. Only going above it is scrolling up. */
  const placed = useRef(0);
  const following = useRef(true);
  /** The person has not moved from where we left them, or is at the end. */
  const resting = useRef(true);
  const [messages, status, failure] = step;

  const place = useCallback(() => {
    const pane = log.current;
    if (!pane) return;
    resting.current = true;
    // Behind the other tab of a phone it cannot scroll: the observer calls again when it shows.
    if (!pane.clientHeight) return;
    pane.scrollTop = pane.scrollHeight;
    const card = opened ? pane.querySelector(`[data-proposal="${CSS.escape(opened)}"], [data-card="${CSS.escape(opened)}"]`) : null;
    const above = card ? card.getBoundingClientRect().top - pane.getBoundingClientRect().top : 0;
    if (above < 0) pane.scrollTop += above - 12;
    placed.current = pane.scrollTop;
  }, [opened]);

  useEffect(() => {
    if (status === "submitted") following.current = true;
    if (following.current) place();
  }, [messages, status, failure, place]);

  // The keyboard, the shortcuts and the tabs of a phone change the height without a scroll.
  useEffect(() => {
    const pane = log.current;
    if (!pane) return;
    const observer = new ResizeObserver(() => {
      if (following.current && resting.current) place();
    });
    observer.observe(pane);
    return () => observer.disconnect();
  }, [place]);

  function onScroll() {
    const pane = log.current;
    if (!pane?.clientHeight || Math.abs(pane.scrollTop - placed.current) <= 2) return;
    const atEnd = pane.scrollHeight - pane.scrollTop - pane.clientHeight < NEAR;
    following.current = atEnd || pane.scrollTop > placed.current;
    resting.current = atEnd;
    if (atEnd) placed.current = pane.scrollTop;
  }

  return { log, onScroll };
}
