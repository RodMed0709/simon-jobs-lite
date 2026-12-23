import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { Dictionary } from "@/i18n";
import type { Cv, SectionRef } from "@/lib/cv/schema";
import { store } from "@/lib/state/store";
import { sectionNamer } from "./section-name";

type Drag = { key: SectionRef; from: number; to: number; shift: number };

/** Height of a section while they are folded to be moved. Same value as in styles/sheet-editing.css. */
const ROW = 52;

/** Moves whole sections, by dragging their handle or with the arrow keys. `announce` tells screen readers. */
export function useSectionOrder(cv: Cv, t: Dictionary, announce: (text: string) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const list = useRef<HTMLDivElement>(null);
  /** Pointer position, and where it was over the folded list when the drag began. */
  const grab = useRef({ y: 0, origin: 0 });

  const draggedKey = drag?.key;
  // Folding changes the page under the pointer: bring the grabbed section back to it before painting.
  useLayoutEffect(() => {
    if (!draggedKey || !list.current) return;
    const row = list.current.querySelector(`[data-section="${draggedKey}"]`);
    const pane = list.current.closest(".mat");
    if (!row || !pane) return;
    const center = () => row.getBoundingClientRect().top + ROW / 2;
    pane.scrollTop += center() - grab.current.y;
    grab.current.origin = grab.current.y;
  }, [draggedKey]);

  function move(key: SectionRef, to: number) {
    const order = cv.sectionOrder.filter((other) => other !== key);
    order.splice(to, 0, key);
    store.setOrder(order);
    announce(t.sheet.moved(sectionNamer(t)(key, cv), to + 1, order.length));
    requestAnimationFrame(() => {
      const handle = document.querySelector<HTMLElement>(`[data-section="${key}"] .grip`);
      handle?.focus({ preventScroll: true });
      handle?.scrollIntoView({ block: "center" });
    });
  }

  const grip = (key: SectionRef, index: number) => ({
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      grab.current = { y: event.clientY, origin: event.clientY };
      setDrag({ key, from: index, to: index, shift: 0 });
    },
    onPointerMove(event: PointerEvent<HTMLButtonElement>) {
      if (!drag) return;
      const shift = event.clientY - grab.current.origin;
      const to = Math.max(0, Math.min(cv.sectionOrder.length - 1, Math.round(drag.from + shift / ROW)));
      setDrag({ ...drag, shift, to });
    },
    onPointerUp() {
      if (!drag) return;
      setDrag(null);
      if (drag.to !== drag.from) move(drag.key, drag.to);
    },
    onPointerCancel: () => setDrag(null),
    onKeyDown(event: KeyboardEvent) {
      const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
      if (event.key === "Escape") setDrag(null);
      if (!step) return;
      event.preventDefault();
      const to = index + step;
      if (to >= 0 && to < cv.sectionOrder.length) move(key, to);
    },
  });

  /** The others step aside while one is dragged; the real order changes on release. */
  function offset(index: number): CSSProperties | undefined {
    if (!drag) return undefined;
    if (index === drag.from) return { transform: `translateY(${drag.shift}px)` };
    const gap = index > drag.from && index <= drag.to ? -ROW : index < drag.from && index >= drag.to ? ROW : 0;
    return { transform: `translateY(${gap}px)` };
  }

  return { list, dragged: draggedKey, grip, move, offset };
}
