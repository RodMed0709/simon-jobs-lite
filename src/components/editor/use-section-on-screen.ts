import { useEffect, useRef, useState, type RefObject } from "react";
import { sectionOnScreen, type OutlineRef } from "@/lib/state/outline";

export const placeOf = (ref: OutlineRef) => (ref === "person" ? '[data-block="person"]' : `[data-section="${CSS.escape(ref)}"]`);

/** Follows the page as it scrolls. A picked section stays marked until the person scrolls on their own. */
export function useSectionOnScreen(pane: RefObject<HTMLElement | null>, refs: OutlineRef[]) {
  const [current, setCurrent] = useState<OutlineRef | null>(null);
  const picked = useRef(false);
  const key = refs.join(" ");

  useEffect(() => {
    const el = pane.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      // While the chat covers the page on a phone there is nothing to measure.
      if (picked.current || el.clientHeight === 0) return;
      const places = (key.split(" ") as OutlineRef[]).flatMap((ref) => {
        const place = el.querySelector(placeOf(ref));
        return place ? [{ ref, top: place.getBoundingClientRect().top }] : [];
      });
      setCurrent(sectionOnScreen(places, {
        top: el.getBoundingClientRect().top,
        height: el.clientHeight,
        scrolled: el.scrollTop,
        scrollable: el.scrollHeight - el.clientHeight,
      }));
    };
    const later = () => {
      frame ||= requestAnimationFrame(measure);
    };
    const release = () => {
      picked.current = false;
    };
    const own = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    later();
    el.addEventListener("scroll", later, { passive: true });
    for (const name of own) el.addEventListener(name, release, { passive: true });
    const size = new ResizeObserver(later);
    size.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", later);
      for (const name of own) el.removeEventListener(name, release);
      size.disconnect();
    };
  }, [pane, key]);

  function pick(ref: OutlineRef) {
    picked.current = true;
    setCurrent(ref);
  }

  return { current, pick };
}
