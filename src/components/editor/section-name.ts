import type { Dictionary } from "@/i18n";
import type { Cv } from "@/lib/cv/schema";
import { customOf, isFixed } from "@/lib/cv/sections";

/** What the interface calls a section, in the language of the page: the person's own title first. */
export const sectionNamer = (t: Dictionary) => (ref: string, cv: Cv): string =>
  (isFixed(ref) ? cv.headings[ref]?.trim() : customOf(cv, ref)?.title) || t.sections[ref] || t.structure.untitled;
