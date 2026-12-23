import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { Dictionary } from "@/i18n";
import { bulletDestinations, itemDestinations } from "@/lib/cv/destinations";
import type { Cv, SectionRef } from "@/lib/cv/schema";
import { sectionOfItem } from "@/lib/cv/structure";
import { itemPath } from "@/lib/state/fields";
import { getAt } from "@/lib/state/paths";
import { store } from "@/lib/state/store";
import { autoscroll } from "./autoscroll";
import { flashText } from "./flash";

/** A job, diploma or entry; or one line of them, with its place in the list. */
export type Held = { id: string; name: string; line?: number };

/** A place between two things where the held one can go. `spot` is where it will be, to light it up. */
type Gap = { y: number; box: DOMRect; drop: () => boolean; spot: { blocks: string[]; text: string }; same: boolean };

const MAX_LINES = 12;
/** A press that moves less than this is not a drag. */
const SLACK = 4;

const find = (root: Element, selector: string) => root.querySelector<HTMLElement>(selector);
const baseOf = (cv: Cv, id: string) => itemPath(sectionOfItem(cv, id)!, id);

/** The space before each thing of a list, and after the last one. */
function between(list: Element, things: Element[], make: (index: number) => Omit<Gap, "y" | "box">): Gap[] {
  const box = list.getBoundingClientRect();
  const edges = things.map((thing) => thing.getBoundingClientRect());
  const ys = [...edges.map((edge) => edge.top), edges.at(-1)?.bottom ?? box.top];
  return ys.map((y, index) => ({ y, box, ...make(index) }));
}

const landing = (from: number, index: number) => (index > from ? index - 1 : index);

function lineGaps(page: Element, cv: Cv, id: string, at: number): Gap[] {
  const own = `${baseOf(cv, id)}.bullets`;
  const text = String(getAt(cv, `${own}.${at}`) ?? "");
  const { items, sections } = bulletDestinations(cv, id);
  const lists = [id, ...items.map((item) => item.id)].flatMap((other) => {
    const base = baseOf(cv, other);
    const list = find(page, `[data-block="${CSS.escape(base)}"] > .bullets`);
    const path = `${base}.bullets`;
    const same = path === own;
    if (!list || (!same && list.children.length >= MAX_LINES)) return [];
    return between(list, [...list.children], (index) => ({
      same: same && landing(at, index) === at,
      drop: () => store.dropLine(own, at, path, index),
      spot: { blocks: [`${path}.${same ? landing(at, index) : index}`], text },
    }));
  });
  // In a section of the person's own the line becomes an entry.
  const ends = sections.flatMap((ref): Gap[] => {
    const foot = find(page, `[data-section="${CSS.escape(ref)}"] .section-foot`);
    const box = foot?.getBoundingClientRect();
    return box && text ? [{ y: box.top + 6, box, same: false, drop: () => store.moveBulletTo(id, text, ref), spot: { blocks: [ref], text } }] : [];
  });
  return [...lists, ...ends];
}

function itemGaps(page: Element, cv: Cv, id: string): Gap[] {
  const home = sectionOfItem(cv, id)!;
  return [home, ...itemDestinations(cv, id)].flatMap((ref: SectionRef) => {
    const body = find(page, `[data-section="${CSS.escape(ref)}"] > .section-body`);
    if (!body) return [];
    const things = [...body.querySelectorAll(":scope > .block")];
    const at = things.findIndex((thing) => thing.getAttribute("data-block") === itemPath(ref, id));
    return between(body, things, (index) => ({
      same: ref === home && landing(at, index) === at,
      drop: () => store.dropItem(id, ref, index),
      spot: { blocks: [itemPath(ref, id)], text: "" },
    }));
  });
}

/** Moves jobs, entries and lines by dragging their dots, with a line where they would land. */
export function useDrag(page: RefObject<HTMLElement | null>, t: Dictionary, announce: (text: string) => void) {
  const [held, setHeld] = useState<Held | null>(null);
  const [line, setLine] = useState<CSSProperties | null>(null);
  /** The name of what is held, next to the pointer. */
  const label = useRef<HTMLSpanElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);

  function start(event: ReactPointerEvent, pressed: Held) {
    const paper = page.current;
    const pane = paper?.closest<HTMLElement>(".mat");
    if (event.button !== 0 || !paper || !pane) return;
    cancel.current?.();

    let thing = pressed;
    const lines = () => (getAt(store.get().doc!.cv, `${baseOf(store.get().doc!.cv, pressed.id)}.bullets`) ?? []) as string[];
    if (pressed.line !== undefined) {
      // Leaving a blank line removes it, and the ones below go up.
      const [text, count] = [lines()[pressed.line], lines().length];
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      if (lines().length < count) thing = { ...pressed, line: lines().indexOf(text) };
      if (thing.line === -1) return;
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    const { pointerId } = event;
    const from = { x: event.clientX, y: event.clientY };
    let now = from;
    let target: Gap | null = null;
    let stopScroll: (() => void) | null = null;

    function aim() {
      const { cv } = store.get().doc!;
      const gaps = thing.line === undefined ? itemGaps(paper!, cv, thing.id) : lineGaps(paper!, cv, thing.id, thing.line);
      const distance = (gap: Gap) => Math.abs(gap.y - now.y);
      target = gaps.reduce<Gap | null>((best, gap) => (!best || distance(gap) < distance(best) ? gap : best), null);
      const origin = paper!.getBoundingClientRect();
      setLine(!target || target.same ? null : { top: target.y - origin.top, left: target.box.left - origin.left, width: target.box.width });
      if (label.current) label.current.style.translate = `${now.x - origin.left + 14}px ${now.y - origin.top + 10}px`;
    }

    function move(next: PointerEvent) {
      if (next.pointerId !== pointerId) return;
      now = { x: next.clientX, y: next.clientY };
      if (!stopScroll) {
        if (Math.hypot(now.x - from.x, now.y - from.y) < SLACK) return;
        setHeld(thing);
        stopScroll = autoscroll(pane!, () => now.y, aim);
      }
      aim();
    }

    function end() {
      stopScroll?.();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", escape, true);
      cancel.current = null;
      setHeld(null);
      setLine(null);
    }

    function release(last: PointerEvent) {
      if (last.pointerId !== pointerId) return;
      const goal = stopScroll ? target : null;
      end();
      if (!goal || goal.same || !goal.drop()) return;
      announce(t.page.dropped(thing.name));
      requestAnimationFrame(() => flashText(pane!, goal.spot.blocks, goal.spot.text));
    }

    function escape(key: KeyboardEvent) {
      if (key.key !== "Escape") return;
      key.stopPropagation();
      end();
    }

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", escape, true);
    cancel.current = end;
  }

  return { start, held, line, label };
}
