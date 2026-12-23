/** The before and after of operations on the structure: sections, and things that go from one to another. */

import { applyOperations } from "../cv/operations";
import type { Operation } from "../cv/proposal";
import type { Cv, SectionRef } from "../cv/schema";
import { customOf, findSection, isFixed, listOf, sectionTitle } from "../cv/sections";
import { itemsOf, sectionOfItem } from "../cv/structure";
import type { Change, ChangeGroup } from "./preview";

/** The name of a section as the interface says it. */
export type SectionName = (ref: string, cv: Cv) => string;

type Helpers = {
  plain: (text: string) => Change["before"];
  diffFields: (before: Record<string, unknown>, patch: Record<string, unknown>) => Change[];
  nameOf: (item: Record<string, unknown>) => string;
};

export function describeStructure(cv: Cv, after: Cv, op: Operation, name: SectionName, { plain, diffFields, nameOf }: Helpers): ChangeGroup[] {
  const row = (field: string, before: string, next: string): Change => ({ field, before: plain(before), after: plain(next) });
  const named = (value: string, inside = cv) => {
    const ref = findSection(inside, value);
    return ref ? name(ref, inside) : value;
  };
  const order = (value: Cv) => value.sectionOrder.map((ref) => name(ref, value)).join(", ");
  const newOrder: ChangeGroup = { kind: "order", section: "order", item: null, changes: [row("order", order(cv), order(after))] };
  const itemName = (id: string) => {
    const ref = sectionOfItem(cv, id);
    const item = ref && itemsOf(cv, ref).find((other) => other.id === id);
    return item ? nameOf(item as Record<string, unknown>) || name(ref, cv) : "";
  };

  switch (op.op) {
    case "setSectionOrder":
    case "moveSection":
    case "swapSections":
      return [newOrder];
    case "addSection": {
      const ref = findSection(after, op.title);
      const at = ref ? after.sectionOrder.indexOf(ref) : -1;
      const previous = at > 0 ? name(after.sectionOrder[at - 1], after) : null;
      return [{ kind: "newSection", section: "custom", title: op.title, item: null, changes: [], previous, entries: op.entries }];
    }
    case "renameSection": {
      // What is printed, which for a fixed section is not always what the interface calls it.
      const ref = findSection(cv, op.section);
      const change = row("sectionTitle", ref ? sectionTitle(cv, ref) : op.section, ref ? sectionTitle(after, ref) : op.title);
      return [{ kind: "update", section: "custom", title: named(op.section), item: null, changes: [change] }];
    }
    case "hideSection":
    case "showSection":
      return [{ kind: op.op === "hideSection" ? "hide" : "show", section: "custom", title: named(op.section), item: null, changes: [] }];
    case "removeSection": {
      const ref = findSection(cv, op.section);
      const gone = (ref && customOf(cv, ref)?.entries.map((entry) => nameOf(entry) || entry.bullets.join(" "))) || [];
      return [{ kind: "remove", section: "custom", title: named(op.section), item: null, changes: [row("item", [named(op.section), ...gone].join(". "), "")] }];
    }
    case "addEntry":
      return [{ kind: "add", section: "custom", title: named(op.section), item: null, changes: [], added: op.item }];
    case "updateEntry":
    case "removeEntry": {
      const ref = sectionOfItem(cv, op.id);
      const title = ref ? name(ref, cv) : "";
      const entry = cv.custom.flatMap((section) => section.entries).find((other) => other.id === op.id);
      if (op.op === "updateEntry") return [{ kind: "update", section: "custom", title, item: itemName(op.id) || null, changes: diffFields(entry ?? {}, op.patch) }];
      return [{ kind: "remove", section: "custom", title, item: null, changes: [row("item", entry ? nameOf(entry) || entry.bullets.join(" ") : "", "")] }];
    }
    case "moveItem": {
      const [from, to] = [sectionOfItem(cv, op.id), sectionOfItem(after, op.id)];
      if (!from || !to) return [];
      if (from !== to) return [{ kind: "update", section: "custom", title: itemName(op.id), item: null, changes: [row("place", name(from, cv), name(to, after))] }];
      const names = (value: Cv) => itemsOf(value, from).map((item) => nameOf(item as Record<string, unknown>)).filter(Boolean).join("; ");
      return [{ kind: "order", section: "custom", title: name(from, cv), item: null, changes: [row("order", names(cv), names(after))] }];
    }
    case "moveBullet": {
      const lines = (value: Cv) => (value === cv ? itemName(op.from) : itemName(op.to) || named(op.to, after));
      if (op.from !== op.to) return [{ kind: "update", section: "custom", title: op.text, item: null, changes: [row("place", lines(cv), lines(after))] }];
      const list = (value: Cv) => {
        const ref = sectionOfItem(value, op.from);
        const item = ref && (itemsOf(value, ref).find((other) => other.id === op.from) as { bullets?: string[] } | undefined);
        return item?.bullets?.join(" / ") ?? "";
      };
      return [{ kind: "order", section: "custom", title: itemName(op.from), item: null, changes: [row("order", list(cv), list(after))] }];
    }
    default:
      return [];
  }
}

/** The CV after one step of a proposal; the same one when the step does not fit, which the card says elsewhere. */
export function step(cv: Cv, op: Operation): Cv {
  try {
    return applyOperations(cv, [op]);
  } catch {
    return cv;
  }
}

/** Blocks a structural operation would touch. What does not exist yet marks the section that receives it. */
export function structureBlocks(cv: Cv, op: Operation): string[] {
  const ref = (value: string | undefined) => (value === undefined ? null : findSection(cv, value));
  const block = (id: string) => {
    const home = sectionOfItem(cv, id);
    return home ? [`${listOf(home)}.${id}`] : [];
  };
  switch (op.op) {
    case "renameSection":
    case "moveSection":
    case "swapSections":
    case "hideSection":
    case "removeSection":
    case "addEntry":
      return [ref(op.section)].filter((found): found is SectionRef => found !== null);
    case "addSection":
      // It is there once accepted; before that nothing on the page stands for it.
      return [ref(op.title)].filter((found): found is SectionRef => found !== null);
    case "updateEntry":
    case "removeEntry":
    case "moveItem":
      return block(op.id);
    case "moveBullet":
      return block(op.from);
    default:
      return [];
  }
}

/** Sections that moved, came back, are new or have another title. */
export function changedSections(before: Cv, after: Cv, steady: (a: string[], b: string[]) => Set<string>): string[] {
  const still = steady(before.sectionOrder, after.sectionOrder.filter((ref) => before.sectionOrder.includes(ref)));
  const title = (cv: Cv, ref: SectionRef) => (isFixed(ref) ? cv.headings[ref] : customOf(cv, ref)?.title);
  return after.sectionOrder.filter((ref) => !still.has(ref) || title(before, ref) !== title(after, ref));
}

