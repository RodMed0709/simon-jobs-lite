import type { Cv, SectionRef } from "@/lib/cv/schema";

/** A place of the page the outline can go to: the head of the CV or one of its sections. */
export type OutlineRef = "person" | SectionRef;

/** What is on the page, in its order. Hidden sections are not in `sectionOrder`. */
export const outline = (cv: Cv): OutlineRef[] => ["person", ...cv.sectionOrder];

type Pane = { top: number; height: number; scrolled: number; scrollable: number };

/**
 * The section being read: the last one that starts above a line across the pane.
 * The line goes down as the page is scrolled, so the short sections at the end get their turn.
 */
export function sectionOnScreen(places: { ref: OutlineRef; top: number }[], pane: Pane): OutlineRef | null {
  const share = pane.scrollable > 0 ? Math.min(1, Math.max(0, pane.scrolled / pane.scrollable)) : 0;
  const line = pane.top + pane.height * share;
  let current = places[0]?.ref ?? null;
  for (const { ref, top } of places) if (top <= line) current = ref;
  return current;
}
