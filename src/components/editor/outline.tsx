import { useEffect, useRef, type RefObject } from "react";
import type { Dictionary } from "@/i18n";
import type { Cv } from "@/lib/cv/schema";
import { breakable } from "@/lib/lang";
import { defaultHeadings, isFixed } from "@/lib/cv/sections";
import { outline, type OutlineRef } from "@/lib/state/outline";
import { sectionNamer } from "./section-name";
import { useSectionOnScreen } from "./use-section-on-screen";

type Props = {
  cv: Cv;
  t: Dictionary;
  /** What scrolls: the pane with the page. */
  pane: RefObject<HTMLElement | null>;
  onGo: (ref: OutlineRef) => void;
};

/** The sections of the CV, to go to one with a click: a list beside the page, or a strip over it on narrow screens. */
export function Outline({ cv, t, pane, onGo }: Props) {
  const refs = outline(cv);
  const { current, pick } = useSectionOnScreen(pane, refs);
  const named = sectionNamer(t);
  /** The title written on the page, which is in the language of the CV. */
  const titleOf = (ref: OutlineRef) => {
    if (ref === "person") return t.outline.person;
    return (isFixed(ref) && (cv.headings[ref]?.trim() || defaultHeadings[cv.lang][ref])) || named(ref, cv);
  };
  const list = useRef<HTMLUListElement>(null);

  // Only the list moves: scrollIntoView would also move the page.
  useEffect(() => {
    const box = list.current;
    const mark = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !mark) return;
    const [outer, inner] = [box.getBoundingClientRect(), mark.getBoundingClientRect()];
    box.scrollBy({
      left: inner.left + inner.width / 2 - outer.left - outer.width / 2,
      top: inner.top + inner.height / 2 - outer.top - outer.height / 2,
    });
  }, [current]);

  return (
    <nav className="outline" aria-label={t.outline.label}>
      <ul ref={list}>
        {refs.map((ref) => (
          <li key={ref}>
            <button
              type="button"
              aria-current={current === ref ? "true" : undefined}
              onClick={() => {
                pick(ref);
                onGo(ref);
              }}
            >
              {breakable(titleOf(ref))}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
