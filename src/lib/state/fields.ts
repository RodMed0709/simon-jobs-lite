/** Every text on the page, one by one, with the path of its field and the block it is in. */

import type { Cv, SectionRef } from "../cv/schema";
import { customOf, defaultHeadings, isFixed } from "../cv/sections";
import { itemsOf } from "../cv/structure";

export type Field = { path: string; block: string; text: string };

/** The fields of an item in the order they are read. The first one with text is what it is called. */
const order = ["role", "degree", "name", "label", "title", "company", "school", "issuer", "subtitle", "location", "start", "end", "date", "level", "items", "details"];

/** The path of an item is also the id of its block. */
export const itemPath = (section: SectionRef, id: string) => (isFixed(section) ? `${section}.${id}` : `${section}.entries.${id}`);

export const headingPath = (section: SectionRef) => (isFixed(section) ? `headings.${section}` : `${section}.title`);

export function itemFields(section: SectionRef, item: { id: string }): Field[] {
  const block = itemPath(section, item.id);
  const values = item as unknown as Record<string, string | string[] | undefined>;
  const bullets = (values.bullets ?? []) as string[];
  return [
    ...order.filter((key) => values[key] !== undefined).map((key) => {
      const value = values[key]!;
      return { path: `${block}.${key}`, block, text: typeof value === "string" ? value : value.join(", ") };
    }),
    ...bullets.map((text, i) => ({ path: `${block}.bullets.${i}`, block, text })),
  ];
}

export function headingField(cv: Cv, section: SectionRef): Field {
  const text = isFixed(section) ? (cv.headings[section] ?? defaultHeadings[cv.lang][section]) : (customOf(cv, section)?.title ?? "");
  return { path: headingPath(section), block: section, text };
}

/** Only what is on the page: a hidden section is left out. */
export function fieldsOf(cv: Cv): Field[] {
  const { links, ...person } = cv.person;
  return [
    ...Object.entries(person).map(([key, text]) => ({ path: `person.${key}`, block: "person", text })),
    ...links.map((text, i) => ({ path: `person.links.${i}`, block: "person", text })),
    ...cv.sectionOrder.flatMap((section) => [
      headingField(cv, section),
      ...(section === "summary" ? [{ path: "summary", block: "summary", text: cv.summary }] : itemsOf(cv, section).flatMap((item) => itemFields(section, item))),
    ]),
  ];
}
