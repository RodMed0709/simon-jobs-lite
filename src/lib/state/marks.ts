/** Which words of the page are new, so the marker goes over them and not over the whole block. */

import type { Cv, SectionRef } from "../cv/schema";
import { itemsOf } from "../cv/structure";
import { fieldsOf, headingField, itemFields, type Field } from "./fields";
import { common, diffWords } from "./preview";

/** From and to, as positions in the text of a field. */
export type Range = [number, number];
/** By path of the field. */
export type Marks = Record<string, Range[]>;

const whole = (text: string): Range[] => (text.trim() ? [[0, text.length]] : []);

/** The new words of a text. One that shares almost nothing with the old one is new as a whole. */
export function newWords(before: string, after: string): Range[] {
  const pieces = diffWords(before, after).after;
  const count = (changed: boolean) => pieces.filter((piece) => piece.changed === changed).reduce((sum, piece) => sum + piece.text.length, 0);
  if (count(false) * 4 < count(true)) return whole(after);
  const words = [...after.matchAll(/\S+/g)];
  let at = 0;
  return pieces.flatMap((piece): Range[] => {
    const first = words[at];
    at += piece.text.split(" ").length;
    const last = words[at - 1];
    return piece.changed ? [[first.index, last.index + last[0].length]] : [];
  });
}

/** The same for things separated by commas, where the order says nothing. */
function newItems(before: string[], after: string[]): Range[] {
  let at = 0;
  return after.flatMap((item): Range[] => {
    const start = at;
    at += item.length + 2;
    return before.includes(item) ? [] : [[start, start + item.length]];
  });
}

/** A line is compared with the one it took the place of; one that came from elsewhere is marked whole. */
function newLines(before: string[], after: string[]): Range[][] {
  const out: Range[][] = after.map(() => []);
  let [i, j] = [0, 0];
  for (const [nextI, nextJ] of [...common(before, after), [before.length, after.length]]) {
    const gone = before.slice(i, nextI).filter((line) => !after.includes(line));
    for (let at = j; at < nextJ; at++) out[at] = before.includes(after[at]) ? whole(after[at]) : newWords(gone.shift() ?? "", after[at]);
    [i, j] = [nextI + 1, nextJ + 1];
  }
  return out;
}

type Item = { id: string; bullets?: string[]; items?: string[] };

export function changedTexts(before: Cv, after: Cv): Marks {
  const marks: Marks = {};
  const mark = (path: string, ranges: Range[]) => {
    if (ranges.length > 0) marks[path] = ranges;
  };
  const compare = (field: Field, old: string) => {
    if (field.text !== old) mark(field.path, newWords(old, field.text));
  };

  const loose = (cv: Cv) => fieldsOf(cv).filter(({ path }) => /^(person\.(?!links)|summary$)/.test(path));
  const old = new Map(loose(before).map(({ path, text }) => [path, text]));
  for (const field of loose(after)) compare(field, old.get(field.path) ?? "");
  newLines(before.person.links, after.person.links).forEach((ranges, i) => mark(`person.links.${i}`, ranges));

  const sectionsStay = new Set(common(before.sectionOrder, after.sectionOrder).map(([i]) => before.sectionOrder[i]));
  const home = new Map<string, { section: SectionRef; item: Item }>();
  for (const section of new Set<SectionRef>([...before.sectionOrder, ...after.sectionOrder])) {
    for (const item of itemsOf(before, section)) home.set(item.id, { section, item });
  }

  for (const section of after.sectionOrder) {
    const heading = headingField(after, section);
    if (!sectionsStay.has(section)) mark(heading.path, whole(heading.text));
    else compare(heading, headingField(before, section).text);

    const items = itemsOf(after, section) as Item[];
    const ids = itemsOf(before, section).map(({ id }) => id);
    const stay = new Set(common(ids, items.map(({ id }) => id).filter((id) => ids.includes(id))).map(([i]) => ids[i]));
    for (const item of items) {
      const fields = itemFields(section, item);
      const from = home.get(item.id);
      if (!from) {
        for (const { path, text } of fields) mark(path, whole(text));
        continue;
      }
      if (from.section === section) {
        const values = from.item as unknown as Record<string, string>;
        for (const field of fields) {
          const key = field.path.slice(field.path.lastIndexOf(".") + 1);
          if (key === "items") mark(field.path, newItems(from.item.items ?? [], item.items ?? []));
          else if (!field.path.includes(".bullets.")) compare(field, values[key] ?? "");
        }
        newLines(from.item.bullets ?? [], item.bullets ?? []).forEach((ranges, i) => mark(`${fields[0].block}.bullets.${i}`, ranges));
      }
      // It says the same in another place: its name is enough to find it.
      const name = fields.find(({ text }) => text);
      if (!stay.has(item.id) && name) mark(name.path, whole(name.text));
    }
  }
  return marks;
}
