import { useEffect, useRef } from "react";

/**
 * Keeps the end of the talk in view while the person is there. A proposal that does not fit is shown from its
 * start, where it says what changes. `step` is anything that changes when there is something new.
 */
export function useLogScroll(step: readonly [messages: unknown, status: string, failure: unknown], opened: string | undefined) {
  const log = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [messages, status, failure] = step;

  useEffect(() => {
    const pane = log.current;
    if (!pane) return;
    if (status === "submitted") following.current = true;
    if (!following.current) return;
    pane.scrollTop = pane.scrollHeight;
    const card = opened ? pane.querySelector(`[data-proposal="${CSS.escape(opened)}"], [data-card="${CSS.escape(opened)}"]`) : null;
    const above = card ? card.getBoundingClientRect().top - pane.getBoundingClientRect().top : 0;
    if (above < 0) pane.scrollTop += above - 12;
  }, [messages, status, failure, opened]);

  function onScroll() {
    const pane = log.current;
    if (pane) following.current = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 60;
  }

  return { log, onScroll };
}
