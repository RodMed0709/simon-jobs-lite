import type { Flag, Sources } from "../cv/contracts";
import { applyOperations } from "../cv/operations";
import type { Operation } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { allSections } from "../cv/sections";
import { itemsOf } from "../cv/structure";
import { plain, strings } from "../text";
import { toolsIn } from "../advice/words";
import { allLostSenses } from "../ai/wording";
import { findUnsupported } from "../verify";
import { describe } from "./preview";

export type Review = {
  /** Facts the proposal brings that nobody gave us. */
  unsupported: Flag[];
  /** Figures, dates, names, contact details and words such as "every day" or "only" that were in the CV and would be gone. */
  lost: string[];
  /** Whole lines that would be gone. */
  lines: string[];
  /** Skills the person never mentioned. */
  skills: string[];
  /** Names, places, languages, levels and tools the person never mentioned. */
  unmentioned: string[];
};

const nothing: Review = { unsupported: [], lost: [], lines: [], skills: [], unmentioned: [] };

const figures = (text: string) => text.match(/\$?\d+(?:[.,:/]\d+)*\s?%?/g)?.map((figure) => figure.trim()) ?? [];

const entries = (cv: Cv) => cv.custom.flatMap((section) => section.entries);

/** Bullets of the items that are in `a` and nowhere in `b`. */
function goneWith(a: Cv, b: Cv): string[] {
  const left = new Set([...b.experience, ...entries(b)].map((item) => item.id));
  // A line that found another home is not lost.
  const text = plain(strings(b).join("\n"));
  return [...a.experience, ...entries(a)].filter((item) => !left.has(item.id)).flatMap((item) => item.bullets).filter((line) => !text.includes(plain(line)));
}

/** What the items that changed section say now: a group of skills told in one line is still there. */
function movedText(a: Cv, b: Cv): string {
  const places = (cv: Cv) => new Map(allSections(cv).flatMap((ref) => itemsOf(cv, ref).map((item) => [item.id, { ref, item }] as const)));
  const old = places(a);
  return plain([...places(b)].filter(([id, { ref }]) => old.has(id) && old.get(id)!.ref !== ref).flatMap(([, { item }]) => strings(item)).join("\n"));
}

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
    ...entries(cv).flatMap((e) => [e.title, e.subtitle]),
  ];
  const prose = [
    cv.summary,
    ...cv.experience.flatMap((e) => [e.start, e.end, ...e.bullets]),
    ...cv.education.flatMap((e) => [e.start, e.end, e.details]),
    ...cv.certifications.map((c) => c.date),
    ...entries(cv).flatMap((e) => [e.start, e.end, ...e.bullets]),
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

/** Texts that no other check looks at, because they are neither a figure, a date nor an employer. */
const loose = (cv: Cv) => [
  cv.person.name,
  cv.person.location,
  ...[...cv.experience, ...entries(cv)].map((e) => e.location),
  ...cv.languages.flatMap((l) => [l.name, l.level]),
];

const MONTH = /^(?:January|February|March|April|May|June|July|August|September|October|November|December)$/;

/**
 * "SAP", "Salesforce": names written with a capital in the middle of a sentence. In German every noun has one, so
 * there only codes and known tools are looked at.
 */
const properNames = (cv: Cv) =>
  cv.lang === "de" ? strings([cv.summary, [...cv.experience, ...entries(cv)].map((e) => e.bullets)]).flatMap(toolsIn) : capitalNames(cv);

const capitalNames = (cv: Cv) =>
  [cv.summary, ...[...cv.experience, ...entries(cv)].flatMap((e) => e.bullets)].flatMap((text) =>
    [...text.matchAll(/(?<=[\p{L}\p{N},;)] )\p{Lu}[\p{L}\p{N}+#]+/gu)].map(([name]) => name).filter((name) => !MONTH.test(name)),
  );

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
  const cut = changes
    .filter((change) => (change.field === "bullets" || change.field === "summary") && change.before.length > 0 && change.after.length === 0)
    .map((change) => change.before.map((piece) => piece.text).join(" "));
  const page = plain(strings(after).join("\n"));
  const lines = [...cut.filter((line) => !page.includes(plain(line))), ...goneWith(cv, after)];
  const moved = movedText(cv, after);

  // A renamed job or a corrected name shows as before and after; only what is emptied or cut is a loss.
  const replaced = new Set(
    changes
      .filter((change) => change.after.length > 0 && ["name", "role", "degree", "title", "location"].includes(change.field))
      .map((change) => plain(change.before.map((piece) => piece.text).join(" "))),
  );
  const said = plain([sources.file, ...sources.said, ...sources.confirmed].join("\n"));
  const skillsOf = (value: Cv) => value.skills.flatMap((group) => group.items);

  const words = (text: string) => plain(text).match(/[\p{L}\p{N}+#]+/gu) ?? [];
  const mentioned = new Set(words([said, ...strings({ ...cv, sectionOrder: [] })].join(" ")));

  const bullets = (value: Cv, id: string) => value.experience.find((job) => job.id === id)?.bullets ?? [];
  const softened = operations.flatMap((operation) =>
    operation.op === "updateExperience" ? allLostSenses(bullets(cv, operation.id), bullets(after, operation.id)) : operation.op === "setSummary" ? allLostSenses([cv.summary], [after.summary]) : [],
  );

  return {
    unmentioned: [...new Set([...missing(loose(after), loose(cv)), ...properNames(after)])].filter((text) => words(text).some((one) => !mentioned.has(one))),
    unsupported: findUnsupported(after, sources).filter((flag) => !known.has(key(flag))),
    lost: [
      ...new Set([
        ...missing(facts(cv), facts(after)).filter((fact) => !replaced.has(plain(fact)) && !moved.includes(plain(fact)) && !lines.some((line) => line.includes(fact))),
        ...softened,
      ]),
    ],
    lines,
    skills: missing(skillsOf(after), skillsOf(cv)).filter((skill) => !said.includes(plain(skill))),
  };
}
