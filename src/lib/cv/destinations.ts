/** Where the page offers to move something. Only places that can hold all of it. */

import { fromEntry, toEntry } from "./convert";
import type { Cv, SectionRef } from "./schema";
import { allSections, refOf } from "./sections";
import { sectionOfItem } from "./structure";

export function itemDestinations(cv: Cv, id: string): SectionRef[] {
  const from = sectionOfItem(cv, id);
  const entry = from && toEntry(cv, from, id);
  return entry ? allSections(cv).filter((ref) => ref !== from && fromEntry(ref, entry) !== null) : [];
}

/** Other jobs and entries, by name, and then the person's own sections, where the line becomes an entry. */
export function bulletDestinations(cv: Cv, from: string): { items: { id: string; name: string }[]; sections: SectionRef[] } {
  const items = [
    ...cv.experience.map((job) => ({ id: job.id, name: job.role || job.company })),
    ...cv.custom.flatMap((section) => section.entries.map((entry) => ({ id: entry.id, name: entry.title || entry.subtitle }))),
  ];
  return { items: items.filter((item) => item.id !== from && item.name), sections: cv.custom.map(refOf) };
}
