/** Takes the eye to a text of the page: brings it into view and lights it up for a moment. */

import { findText } from "@/lib/state/locate";

/** A little longer than the animation in styles/page-tools.css. */
const LASTS = 2600;

/** The texts to look in, for a block or a single field. */
function placesOf(root: HTMLElement, blocks: string[]): HTMLElement[] {
  return blocks.flatMap((id) => {
    const name = CSS.escape(id);
    const found = root.querySelector<HTMLElement>(`[data-block="${name}"], [data-path="${name}"]`);
    return found instanceof HTMLTextAreaElement ? [found.parentElement!] : found ? [found] : [];
  });
}

/** The lines a piece of a field takes up. The copy under each field has the same shape as what is read. */
function linesOf(copy: Element, [from, to]: [number, number]): DOMRect[] {
  const range = document.createRange();
  const nodes = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  let at = 0;
  let started = false;
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const end = at + node.textContent!.length;
    if (!started && from < end) {
      range.setStart(node, from - at);
      started = true;
    }
    if (started && to <= end) {
      range.setEnd(node, to - at);
      return [...range.getClientRects()].filter((line) => line.width > 0);
    }
    at = end;
  }
  return [];
}

/** `blocks` are ids of blocks or paths of fields. Without the text it lights up the first of them; without them, nothing. */
export function flashText(root: HTMLElement, blocks: string[], text: string) {
  root.querySelector(":scope > .flash")?.remove();
  const places = placesOf(root, blocks);
  if (places.length === 0) return;

  let lines: DOMRect[] = [];
  for (const copy of text ? places.flatMap((place) => [...place.querySelectorAll(".field:not(.is-blank) > .field-copy")]) : []) {
    const range = findText(copy.textContent ?? "", text);
    if (range) lines = linesOf(copy, range);
    if (lines.length > 0) break;
  }
  const exact = lines.length > 0;
  if (!exact) lines = [places[0].getBoundingClientRect()];
  // On a phone the page can be behind its tab.
  if (lines[0].width === 0) return;

  const origin = root.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.className = `flash ${exact ? "" : "flash-place"}`;
  layer.setAttribute("aria-hidden", "true");
  for (const line of lines) {
    const light = document.createElement("span");
    light.style.top = `${line.top - origin.top - root.clientTop + root.scrollTop}px`;
    light.style.left = `${line.left - origin.left - root.clientLeft + root.scrollLeft}px`;
    light.style.width = `${line.width}px`;
    light.style.height = `${line.height}px`;
    layer.append(light);
  }
  root.append(layer);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tall = lines[0].height > root.clientHeight * 0.7;
  layer.firstElementChild!.scrollIntoView({ block: tall ? "start" : "center", behavior: calm ? "auto" : "smooth" });
  setTimeout(() => layer.remove(), LASTS);
}
