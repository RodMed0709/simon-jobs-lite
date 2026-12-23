/** Which parts of the CV are done and where to go to fill the ones that are not. */

import type { Cv, SectionKey } from "../cv/schema";
import type { ListSection } from "./paths";

export type PartKey =
  | "name" | "headline" | "email" | "phone" | "location" | "summary"
  | "experience" | "dates" | "bullets" | "education" | "skills" | "languages";

export type Part = {
  key: PartKey;
  done: boolean;
  /** Where to go to complete it: a field that exists, or a section that needs its first item. */
  fix: { field: string } | { line: string } | { add: ListSection };
};

/**
 * What a CV usually carries and whether this one has it. It counts presence, nothing else:
 * it says what is missing and never how good the CV is. Certificates and the person's own sections are optional,
 * so they are left out, and so is a section the person hid.
 */
export function parts(cv: Cv): Part[] {
  const { person, experience } = cv;
  const undated = experience.find((job) => !job.start.trim() || !job.end.trim());
  const bare = experience.find((job) => !job.bullets.some((bullet) => bullet.trim()));
  const field = (key: "name" | "headline" | "email" | "phone" | "location"): Part => ({
    key,
    done: person[key].trim() !== "",
    fix: { field: `person.${key}` },
  });
  const list = (key: "education" | "skills" | "languages"): Part => ({ key, done: cv[key].length > 0, fix: { add: key } });

  const all: Part[] = [
    field("name"),
    field("headline"),
    field("email"),
    field("phone"),
    field("location"),
    { key: "summary", done: cv.summary.trim() !== "", fix: { field: "summary" } },
    { key: "experience", done: experience.length > 0, fix: { add: "experience" } },
  ];
  // With no job yet, asking for its dates too would count the same gap three times.
  if (experience.length > 0) {
    all.push(
      { key: "dates", done: !undated, fix: { field: undated ? `experience.${undated.id}.${undated.start.trim() ? "end" : "start"}` : "" } },
      { key: "bullets", done: !bare, fix: { line: bare ? `experience.${bare.id}.bullets` : "" } },
    );
  }
  const section = (key: PartKey): SectionKey | null =>
    key === "summary" || key === "education" || key === "skills" || key === "languages" ? key : null;
  return [...all, list("education"), list("skills"), list("languages")].filter((part) => {
    const key = section(part.key);
    return !key || cv.sectionOrder.includes(key);
  });
}
