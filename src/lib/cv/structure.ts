/** Applies the operations on the structure of the CV: whole sections, and things that go from one to another. */

import { fromEntry, toEntry } from "./convert";
import type { Operation, Place } from "./proposal";
import type { CustomSection, Cv, SectionRef } from "./schema";
import { allSections, customOf, findSection, isFixed, refOf } from "./sections";
import { plain } from "../text";

export type StructureOperation = Extract<
  Operation,
  { op: "addSection" | "renameSection" | "moveSection" | "swapSections" | "hideSection" | "showSection" | "removeSection" | "addEntry" | "updateEntry" | "removeEntry" | "moveItem" | "moveBullet" | "setSectionOrder" }
>;

/** `code` is one of OperationErrorCode; operations.ts adds which operation it was. */
export class StructureError extends Error {
  constructor(readonly code: "not_found" | "already_exists" | "does_not_fit", readonly detail: string) {
    super(detail);
  }
}

type Item = { id: string };
type NewId = (prefix: "sec" | "entry") => string;

const missing = (what: string) => new StructureError("not_found", what);

function sectionNamed(cv: Cv, name: string): SectionRef {
  const ref = findSection(cv, name);
  if (!ref) throw missing(name);
  return ref;
}

function customNamed(cv: Cv, name: string): CustomSection {
  const custom = customOf(cv, sectionNamed(cv, name));
  if (!custom) throw new StructureError("does_not_fit", name);
  return custom;
}

export function itemsOf(cv: Cv, ref: SectionRef): Item[] {
  if (ref === "summary") return [];
  return isFixed(ref) ? cv[ref] : (customOf(cv, ref)?.entries ?? []);
}

export function withItems(cv: Cv, ref: SectionRef, items: Item[]): Cv {
  if (isFixed(ref)) return { ...cv, [ref]: items };
  return { ...cv, custom: cv.custom.map((section) => (refOf(section) === ref ? { ...section, entries: items as CustomSection["entries"] } : section)) };
}

/** The section that holds an item. */
export function sectionOfItem(cv: Cv, id: string): SectionRef | null {
  return allSections(cv).find((ref) => itemsOf(cv, ref).some((item) => item.id === id)) ?? null;
}

/** Puts `value` in the list, taking it out of its old place first. Without a place it stays, or goes to the end. */
export function placed<T>(list: T[], value: T, place: Place, find: (name: string) => T | undefined): T[] {
  const from = list.indexOf(value);
  // Only that one: two lines can say the same.
  const rest = list.filter((_, i) => i !== from);
  const beside = place.before ?? place.after;
  let at = from === -1 ? rest.length : from;
  if (beside !== undefined) {
    const target = find(beside);
    // "Before itself" is where it already is.
    if (target !== value) {
      const index = target === undefined ? -1 : rest.indexOf(target);
      if (index === -1) throw missing(beside);
      at = place.before !== undefined ? index : index + 1;
    }
  } else if (place.position === "first") at = 0;
  else if (place.position === "last") at = rest.length;
  else if (place.position && from !== -1) at = Math.min(rest.length, Math.max(0, from + (place.position === "one_up" ? -1 : 1)));
  return [...rest.slice(0, at), value, ...rest.slice(at)];
}

function withIds(cv: Cv, op: StructureOperation): StructureOperation {
  if (op.op === "moveBullet") return { ...op, from: idOf(cv, op.from), to: findSection(cv, op.to) ? op.to : idOf(cv, op.to) };
  return op.op === "updateEntry" || op.op === "removeEntry" || op.op === "moveItem" ? { ...op, id: idOf(cv, op.id) } : op;
}

function placeSection(cv: Cv, ref: SectionRef, place: Place): Cv {
  return { ...cv, sectionOrder: placed<SectionRef>(cv.sectionOrder, ref, place, (name) => findSection(cv, name) ?? undefined) };
}

/** Something put in a hidden section would vanish from the page, so the section comes back. */
export function shown(cv: Cv, ref: SectionRef): Cv {
  return cv.sectionOrder.includes(ref) ? cv : { ...cv, sectionOrder: [...cv.sectionOrder, ref] };
}

/** An item by its id, or by its title when only one has it: what the same proposal adds has no id yet. */
function idOf(cv: Cv, name: string): string {
  const refs = allSections(cv);
  const ids = refs.flatMap((ref) => itemsOf(cv, ref).map((item) => item.id));
  if (ids.includes(name)) return name;
  const called = refs.flatMap((ref) => itemsOf(cv, ref).filter((item) => plain(toEntry(cv, ref, item.id)?.title ?? "") === plain(name)));
  return called.length === 1 ? called[0].id : name;
}

function insert(cv: Cv, ref: SectionRef, item: Item, place: Place): Cv {
  const list = itemsOf(cv, ref);
  return shown(withItems(cv, ref, placed(list, item, place, (name) => list.find((other) => other.id === idOf(cv, name)))), ref);
}

function moveItem(cv: Cv, op: Extract<Operation, { op: "moveItem" }>): Cv {
  const from = sectionOfItem(cv, op.id);
  if (!from) throw missing(op.id);
  const to = op.section === undefined ? from : sectionNamed(cv, op.section);
  if (to === from) return insert(cv, from, itemsOf(cv, from).find((item) => item.id === op.id)!, op);
  const converted = fromEntry(to, toEntry(cv, from, op.id)!);
  if (!converted) throw new StructureError("does_not_fit", op.section ?? to);
  const without = withItems(cv, from, itemsOf(cv, from).filter((item) => item.id !== op.id));
  // The id goes along, so whoever compares both versions knows it is the same thing.
  return insert(without, to, { ...converted, id: op.id }, op);
}

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

function moveBullet(cv: Cv, op: Extract<Operation, { op: "moveBullet" }>, newId: NewId): Cv {
  const from = sectionOfItem(cv, op.from);
  const owner = from && (itemsOf(cv, from).find((item) => item.id === op.from) as (Item & { bullets?: string[] }) | undefined);
  const bullet = owner?.bullets?.find((other) => squash(other) === squash(op.text));
  if (!from || !owner?.bullets || bullet === undefined) throw missing(owner ? op.text : op.from);

  const replace = (value: Cv, ref: SectionRef, id: string, bullets: string[]) =>
    withItems(value, ref, itemsOf(value, ref).map((item) => (item.id === id ? { ...item, bullets } : item)));
  if (op.to === op.from) return replace(cv, from, op.from, placed(owner.bullets, bullet, op, () => undefined));

  const at = owner.bullets.indexOf(bullet);
  const without = replace(cv, from, op.from, owner.bullets.filter((_, i) => i !== at));
  const home = sectionOfItem(cv, op.to);
  if (home) {
    const target = itemsOf(cv, home).find((item) => item.id === op.to) as Item & { bullets?: string[] };
    if (!target.bullets) throw new StructureError("does_not_fit", op.to);
    return shown(replace(without, home, op.to, op.position === "first" ? [bullet, ...target.bullets] : [...target.bullets, bullet]), home);
  }
  // To a section of the person's own, as an entry that is only that line.
  const section = customNamed(cv, op.to);
  const entry = { id: newId("entry"), title: "", subtitle: "", location: "", start: "", end: "", bullets: [bullet] };
  return insert(without, refOf(section), entry, op);
}

export function applyStructure(cv: Cv, given: StructureOperation, newId: NewId): Cv {
  const op = withIds(cv, given);
  switch (op.op) {
    case "setSectionOrder":
      return { ...cv, sectionOrder: [...new Set(op.order.map((name) => sectionNamed(cv, name)))] };
    case "addSection": {
      if (findSection(cv, op.title)) throw new StructureError("already_exists", op.title);
      const section = { id: newId("sec"), title: op.title, entries: op.entries.map((entry) => ({ ...entry, id: newId("entry") })) };
      return placeSection({ ...cv, custom: [...cv.custom, section] }, refOf(section), op);
    }
    case "renameSection": {
      const ref = sectionNamed(cv, op.section);
      if (isFixed(ref)) {
        const headings = { ...cv.headings, [ref]: op.title };
        // Without a title of its own it goes back to the usual one.
        if (!op.title) delete headings[ref];
        return { ...cv, headings };
      }
      if (!op.title) throw new StructureError("does_not_fit", op.section);
      return { ...cv, custom: cv.custom.map((section) => (refOf(section) === ref ? { ...section, title: op.title } : section)) };
    }
    case "swapSections": {
      const pair = [sectionNamed(cv, op.section), sectionNamed(cv, op.with)];
      const hidden = pair.findIndex((ref) => !cv.sectionOrder.includes(ref));
      if (hidden !== -1) throw missing(hidden === 0 ? op.section : op.with);
      return { ...cv, sectionOrder: cv.sectionOrder.map((ref) => (pair.includes(ref) ? pair[1 - pair.indexOf(ref)] : ref)) };
    }
    case "moveSection":
    case "showSection":
      return placeSection(cv, sectionNamed(cv, op.section), op);
    case "hideSection": {
      const ref = sectionNamed(cv, op.section);
      return { ...cv, sectionOrder: cv.sectionOrder.filter((other) => other !== ref) };
    }
    case "removeSection": {
      const { id } = customNamed(cv, op.section);
      return { ...cv, custom: cv.custom.filter((section) => section.id !== id), sectionOrder: cv.sectionOrder.filter((ref) => ref !== `custom.${id}`) };
    }
    case "addEntry":
      return insert(cv, refOf(customNamed(cv, op.section)), { ...op.item, id: newId("entry") } as Item, op);
    case "updateEntry":
    case "removeEntry": {
      const ref = sectionOfItem(cv, op.id);
      if (!ref || isFixed(ref)) throw missing(op.id);
      const items = itemsOf(cv, ref);
      if (op.op === "removeEntry") return withItems(cv, ref, items.filter((item) => item.id !== op.id));
      const patch = Object.fromEntries(Object.entries(op.patch).filter(([, value]) => value !== undefined));
      return withItems(cv, ref, items.map((item) => (item.id === op.id ? { ...item, ...patch } : item)));
    }
    case "moveItem":
      return moveItem(cv, op);
    case "moveBullet":
      return moveBullet(cv, op, newId);
  }
}
