/** Reads and writes one value of the CV by its path, such as "experience.<id>.bullets.0". */

import type { Cv, SectionKey } from "../cv/schema";
import { allSections, listOf } from "../cv/sections";
import { itemsOf } from "../cv/structure";
import { common } from "./preview";
import { changedSections } from "./preview-structure";

export type ListSection = Exclude<SectionKey, "summary">;

type Step = string | number;

/** "experience.<id>.bullets.0" to concrete keys. List items are addressed by id, everything else by key. */
function resolve(cv: Cv, path: string): Step[] | null {
  const parts = path.split(".");
  const steps: Step[] = [];
  let node: unknown = cv;
  for (const part of parts) {
    let step: Step = part;
    if (Array.isArray(node)) {
      const byId = node.findIndex((item) => typeof item === "object" && item !== null && item.id === part);
      step = byId >= 0 ? byId : /^\d+$/.test(part) ? Number(part) : -1;
      if (step === -1 || (step as number) >= node.length) return null;
    } else if (typeof node !== "object" || node === null || !(part in node)) {
      return null;
    }
    steps.push(step);
    node = (node as Record<Step, unknown>)[step];
  }
  return steps;
}

export function getAt(cv: Cv, path: string): unknown {
  const steps = resolve(cv, path);
  if (!steps) return undefined;
  return steps.reduce<unknown>((node, step) => (node as Record<Step, unknown>)[step], cv);
}

/** Returns the same object when the path no longer exists. */
export function setAt(cv: Cv, path: string, value: unknown): Cv {
  const steps = resolve(cv, path);
  if (!steps) return cv;
  const write = (node: unknown, depth: number): unknown => {
    if (depth === steps.length) return value;
    const step = steps[depth];
    if (Array.isArray(node)) return node.map((item, i) => (i === step ? write(item, depth + 1) : item));
    const record = node as Record<Step, unknown>;
    return { ...record, [step]: write(record[step], depth + 1) };
  };
  return write(cv, 0) as Cv;
}

/** Fields made of whole sentences. The rest hold a single fact. */
export function isProse(path: string): boolean {
  return path === "summary" || /\.(bullets\.\d+|details)$/.test(path);
}

/**
 * What the person contributed with a manual edit. In a sentence only the words they typed count:
 * fixing a typo must not vouch for a figure that was already there.
 */
export function typedText(path: string, before: string, after: string): string {
  if (!isProse(path)) return after.trim();
  const a = before.split(/\s+/).filter(Boolean);
  const b = after.split(/\s+/).filter(Boolean);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return b.slice(start, b.length - end).join(" ");
}

/** Takes an unconfirmed fact out: the sentence that states it in prose, the whole value elsewhere. */
export function removeFact(cv: Cv, path: string, value: string): Cv {
  const current = getAt(cv, path);
  if (typeof current !== "string") return cv;

  let next = "";
  if (isProse(path)) {
    const sentences = current.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*\s*/g) ?? [current];
    // "5" is not in "15 años" nor in "1,500".
    const whole = new RegExp(`(?<![\\p{L}\\p{N}]|\\d[.,])${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}]|[.,]\\d)`, "u");
    const kept = sentences.filter((sentence) => !whole.test(sentence));
    next = kept.length === sentences.length ? "" : kept.join("").trim();
  }
  if (next === "" && /\.\d+$/.test(path)) return removeIndex(cv, path);
  return setAt(cv, path, next);
}

/** Drops one entry of a plain list, e.g. "person.links.1". */
export function removeIndex(cv: Cv, path: string): Cv {
  const cut = path.lastIndexOf(".");
  const parent = path.slice(0, cut);
  const index = Number(path.slice(cut + 1));
  const list = getAt(cv, parent);
  if (!Array.isArray(list)) return cv;
  return setAt(cv, parent, list.filter((_, i) => i !== index));
}

/** Keys of the blocks that differ: "person", "summary", "experience.<id>"... */
export function changedBlocks(before: Cv, after: Cv): string[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const keys: string[] = [];
  if (!same(before.person, after.person)) keys.push("person");
  if (before.summary !== after.summary) keys.push("summary");
  /** Those that keep their order. The rest are the ones that moved. */
  const steady = (a: string[], b: string[]) => new Set(common(a, b).map(([i]) => a[i]));
  for (const section of allSections(after)) {
    const items = itemsOf(after, section);
    const old = new Map<string, unknown>(itemsOf(before, section).map((item) => [item.id, item]));
    const still = steady([...old.keys()], items.map((item) => item.id).filter((id) => old.has(id)));
    for (const item of items) if (!same(old.get(item.id), item) || !still.has(item.id)) keys.push(`${listOf(section)}.${item.id}`);
  }
  return [...new Set([...keys, ...changedSections(before, after, steady)])];
}

/** Puts one before the one at `index`, counted before the move. The same list when it was already there. */
export function relocate<T>(list: T[], from: number, index: number): T[] {
  const to = index > from ? index - 1 : index;
  if (from < 0 || to === from) return list;
  const next = list.filter((_, i) => i !== from);
  next.splice(to, 0, list[from]);
  return next;
}

/** The same list when there is nowhere to go. */
export function swap<T>(list: T[], from: number, step: 1 | -1): T[] {
  const to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
