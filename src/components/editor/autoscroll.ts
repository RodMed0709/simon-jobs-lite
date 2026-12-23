/** How close to the edge the page starts to move, and how much per frame at the very edge. */
const EDGE = 80;
const FASTEST = 16;

/** Moves the page while something is held near its top or bottom. Returns how to stop. */
export function autoscroll(pane: Element, pointer: () => number, onScroll: () => void): () => void {
  let frame = requestAnimationFrame(function step() {
    const { top, bottom } = pane.getBoundingClientRect();
    const y = pointer();
    const push = y < top + EDGE ? y - top - EDGE : y > bottom - EDGE ? y - bottom + EDGE : 0;
    const before = pane.scrollTop;
    if (push) pane.scrollTop += Math.max(-1, Math.min(1, push / EDGE)) * FASTEST;
    if (pane.scrollTop !== before) onScroll();
    frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}
