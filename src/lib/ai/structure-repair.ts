/** Mends changes of structure that a small model writes the long way, so they need no second call. */

import { applyOperations } from "../cv/operations";
import type { Operation } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { fromEntry, toEntry } from "../cv/convert";
import { findSection } from "../cv/sections";
import { sectionOfItem } from "../cv/structure";
import { plain } from "../text";

type Raw = Record<string, unknown>;

/** Written as `position: "after"` next to `after: "experience"`: the second already says it. */
export function mendPlaces(operations: unknown): unknown {
  if (!Array.isArray(operations)) return operations;
  return operations.map((op: Raw) => {
    if (op?.position !== "before" && op?.position !== "after") return op;
    return Object.fromEntries(Object.entries(op).filter(([key]) => key !== "position"));
  });
}

const titleOf = (cv: Cv, id: string) => {
  const from = sectionOfItem(cv, id);
  return plain((from && toEntry(cv, from, id)?.title) || "").trim();
};

/** The thing a proposal deletes to write it again somewhere else, or null. */
export function rewrittenMove(operations: Operation[], cv: Cv): { remove: Operation & { id: string }; add: Operation; entry: number; section: string } | null {
  for (const remove of operations) {
    if (remove.op !== "removeItem" && remove.op !== "removeEntry") continue;
    const title = titleOf(cv, remove.id);
    const from = sectionOfItem(cv, remove.id);
    if (!title || !from) continue;
    const content = toEntry(cv, from, remove.id)!;
    for (const add of operations) {
      if (add.op !== "addSection" && add.op !== "addEntry") continue;
      const entries = add.op === "addSection" ? add.entries : [add.item];
      const entry = entries.findIndex((other) => plain(other.title).trim() === title);
      const section = add.op === "addSection" ? add.title : add.section;
      const to = add.op === "addSection" ? "custom." : findSection(cv, section);
      if (entry !== -1 && (to === null || to === "custom." || fromEntry(to, content))) return { remove, add, entry, section };
    }
  }
  return null;
}

/** Turns "delete it and write it again" into a move, which cannot change a word. */
function asMoves(operations: Operation[], cv: Cv): Operation[] {
  let list = operations;
  for (let found = rewrittenMove(list, cv); found; found = rewrittenMove(list, cv)) {
    const { remove, add, entry, section } = found;
    const move: Operation = { op: "moveItem", id: remove.id, section };
    list = list.flatMap((op): Operation[] => {
      if (op === remove) return [];
      if (op !== add) return [op];
      return op.op === "addSection" ? [{ ...op, entries: op.entries.filter((_, i) => i !== entry) }, move] : [move];
    });
  }
  return list;
}

const REDUNDANT = new Set(["setSectionOrder", "moveSection", "showSection", "hideSection", "renameSection"]);

/** Leaves out steps that change nothing next to others that do: an order repeated, a section hidden twice. */
function withoutEcho(operations: Operation[], original: Cv): Operation[] {
  let cv = original;
  return operations.filter((op) => {
    try {
      const next = applyOperations(cv, [op]);
      const idle = JSON.stringify(next) === JSON.stringify(cv);
      cv = next;
      return !(idle && REDUNDANT.has(op.op));
    } catch {
      return true;
    }
  });
}

/** The section a proposal puts last, when a later step of the same proposal puts something under it. */
export function buriedLast(operations: Operation[], cv: Cv): string | null {
  const last = operations.flatMap((op) => (op.op === "addSection" && op.position === "last" ? [op.title] : op.op === "moveSection" && op.position === "last" ? [op.section] : []));
  if (last.length !== 1) return null;
  try {
    const after = applyOperations(cv, operations);
    const place = after.sectionOrder.indexOf(findSection(after, last[0]) ?? "summary");
    const isUnder = place !== -1 && place < after.sectionOrder.length - 1;
    return isUnder ? last[0] : null;
  } catch {
    return null;
  }
}

function keepLast(operations: Operation[], cv: Cv): Operation[] {
  const section = buriedLast(operations, cv);
  return section ? [...operations, { op: "moveSection", section, position: "last" }] : operations;
}

export const mendStructure = (operations: Operation[], cv: Cv): Operation[] => withoutEcho(keepLast(asMoves(operations, cv), cv), cv);
