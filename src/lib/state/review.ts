import type { Flag, Sources } from "../cv/contracts";
import { applyOperations } from "../cv/operations";
import type { Operation } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { findUnsupported } from "../verify";
import { describe } from "./preview";

export type Review = {
  /** Facts the proposal brings that nobody gave us. */
  unsupported: Flag[];
  /** Figures, dates, names and contact details that were in the CV and would be gone. */
  lost: string[];
  /** Whole lines that would be gone. */
  lines: string[];
  /** Skills the person never mentioned. */
  skills: string[];
};

const nothing: Review = { unsupported: [], lost: [], lines: [], skills: [] };

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const figures = (text: string) => text.match(/\$?\d+(?:[.,:/]\d+)*\s?%?/g)?.map((figure) => figure.trim()) ?? [];

/** Every fact as many times as it appears: moving one from a job to another is not losing it. */
function facts(cv: Cv): string[] {
  const { person } = cv;
  const names = [
    person.name, person.email, person.phone, person.location, ...person.links,
    ...cv.experience.flatMap((e) => [e.company, e.role]),
    ...cv.education.flatMap((e) => [e.school, e.degree]),
    ...cv.certifications.flatMap((c) => [c.name, c.issuer]),
    ...cv.skills.flatMap((s) => s.items),
    ...cv.languages.map((l) => l.name),
  ];
  const prose = [
    cv.summary,
    ...cv.experience.flatMap((e) => [e.start, e.end, ...e.bullets]),
    ...cv.education.flatMap((e) => [e.start, e.end, e.details]),
    ...cv.certifications.map((c) => c.date),
  ];
  return [...names.filter((name) => name.trim()), ...prose.flatMap(figures)];
}

function missing(before: string[], after: string[]): string[] {
  const left = new Map<string, number>();
  for (const fact of after) left.set(plain(fact), (left.get(plain(fact)) ?? 0) + 1);
  return before.filter((fact) => {
    const count = left.get(plain(fact)) ?? 0;
    left.set(plain(fact), count - 1);
    return count <= 0;
  });
}

/** What the person should know before accepting. Compares the CV with how it would end up. */
export function review(cv: Cv, sources: Sources, operations: Operation[]): Review {
  let after: Cv;
  try {
    after = applyOperations(cv, operations);
  } catch {
    // It no longer fits; the card says so when accepting.
    return nothing;
  }
  const key = (flag: Flag) => `${flag.kind}:${flag.value}`;
  const known = new Set(findUnsupported(cv, sources).map(key));
  const changes = describe(cv, operations, String).flatMap((group) => (group.kind === "update" ? group.changes : []));
  const lines = changes
    .filter((change) => (change.field === "bullets" || change.field === "summary") && change.before.length > 0 && change.after.length === 0)
    .map((change) => change.before.map((piece) => piece.text).join(" "));

  // A renamed job or a corrected name shows as before and after; only what is emptied or cut is a loss.
  const replaced = new Set(
    changes
      .filter((change) => change.after.length > 0 && ["name", "role", "degree", "location"].includes(change.field))
      .map((change) => plain(change.before.map((piece) => piece.text).join(" "))),
  );
  const said = plain([sources.file, ...sources.said, ...sources.confirmed].join("\n"));
  const skillsOf = (value: Cv) => value.skills.flatMap((group) => group.items);

  return {
    unsupported: findUnsupported(after, sources).filter((flag) => !known.has(key(flag))),
    lost: [...new Set(missing(facts(cv), facts(after)))].filter((fact) => !replaced.has(plain(fact)) && !lines.some((line) => line.includes(fact))),
    lines,
    skills: missing(skillsOf(after), skillsOf(cv)).filter((skill) => !said.includes(plain(skill))),
  };
}
