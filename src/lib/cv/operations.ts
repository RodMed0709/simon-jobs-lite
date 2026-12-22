import { operationSchema, type Operation } from "./proposal";
import { cvSchema, type Cv, type SectionKey } from "./schema";

export type OperationErrorCode =
  /** The operation itself does not match its schema. */
  | "invalid_operation"
  /** It names an item that is not in that section. */
  | "not_found"
  /** The CV would end up breaking the schema (too many items, for instance). */
  | "invalid_result";

export class OperationError extends Error {
  constructor(
    readonly code: OperationErrorCode,
    /** Position in the list of the operation that failed. */
    readonly index: number,
    detail?: string,
  ) {
    super(`Operation ${index}: ${code}${detail ? ` (${detail})` : ""}`);
    this.name = "OperationError";
  }
}

type ItemSection = Exclude<SectionKey, "summary">;
type Item = { id: string };

const sectionPrefix: Record<ItemSection, string> = {
  experience: "exp",
  education: "edu",
  certifications: "cert",
  skills: "skill",
  languages: "lang",
};
const itemSections = Object.keys(sectionPrefix) as ItemSection[];

/**
 * Applies every operation or none. Pure: ids are derived from the ones already
 * in the CV, so previewing a proposal and accepting it give the same result.
 */
export function applyOperations(cv: Cv, ops: Operation[]): Cv {
  const usedIds = new Set(itemSections.flatMap((section) => cv[section].map((item) => item.id)));
  const newId = (section: ItemSection): string => {
    let n = 1;
    while (usedIds.has(`${sectionPrefix[section]}-${n}`)) n++;
    const id = `${sectionPrefix[section]}-${n}`;
    usedIds.add(id);
    return id;
  };

  const steps: Cv[] = [];
  let current = cv;
  ops.forEach((raw, index) => {
    const parsed = operationSchema.safeParse(raw);
    if (!parsed.success) throw new OperationError("invalid_operation", index, parsed.error.issues[0]?.message);
    current = applyOne(current, parsed.data, index, newId);
    steps.push(current);
  });

  const result = cvSchema.safeParse(current);
  if (result.success) return result.data;
  // Only the end result has to be valid, but point at the step that broke it for good.
  let culprit = Math.max(steps.length - 1, 0);
  while (culprit > 0 && !cvSchema.safeParse(steps[culprit - 1]).success) culprit--;
  throw new OperationError("invalid_result", culprit, result.error.issues[0]?.message);
}

function applyOne(cv: Cv, op: Operation, index: number, newId: (section: ItemSection) => string): Cv {
  const add = <T extends Item>(section: ItemSection, list: T[], item: Omit<T, "id">, at: number): Cv => {
    const next = [...list];
    next.splice(at, 0, { ...item, id: newId(section) } as T);
    return { ...cv, [section]: next };
  };
  const update = <T extends Item>(section: ItemSection, list: T[], id: string, patch: Partial<T>): Cv => {
    if (!list.some((item) => item.id === id)) throw new OperationError("not_found", index, `${section}.${id}`);
    return { ...cv, [section]: list.map((item) => (item.id === id ? { ...item, ...withoutUndefined(patch) } : item)) };
  };

  switch (op.op) {
    case "setPerson":
      return { ...cv, person: { ...cv.person, ...withoutUndefined(op.patch) } };
    case "setSummary":
      return { ...cv, summary: op.value };
    case "addExperience":
      return add("experience", cv.experience, op.item, op.index ?? 0);
    case "updateExperience":
      return update("experience", cv.experience, op.id, op.patch);
    case "addEducation":
      return add("education", cv.education, op.item, op.index ?? 0);
    case "updateEducation":
      return update("education", cv.education, op.id, op.patch);
    case "addCertification":
      return add("certifications", cv.certifications, op.item, op.index ?? cv.certifications.length);
    case "updateCertification":
      return update("certifications", cv.certifications, op.id, op.patch);
    case "addSkillGroup":
      return add("skills", cv.skills, op.item, op.index ?? cv.skills.length);
    case "updateSkillGroup":
      return update("skills", cv.skills, op.id, op.patch);
    case "addLanguage":
      return add("languages", cv.languages, op.item, op.index ?? cv.languages.length);
    case "updateLanguage":
      return update("languages", cv.languages, op.id, op.patch);
    case "removeItem": {
      const list: Item[] = cv[op.section];
      if (!list.some((item) => item.id === op.id)) throw new OperationError("not_found", index, `${op.section}.${op.id}`);
      return { ...cv, [op.section]: list.filter((item) => item.id !== op.id) };
    }
    case "setSectionOrder":
      return { ...cv, sectionOrder: [...new Set(op.order)] };
  }
}

function withoutUndefined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) as Partial<T>;
}

/** One difference to show as before/after. An empty side means "was not there". */
export type CvChange = {
  /** Same shape as Flag.path: "summary", "experience.<id>.bullets.0". A whole item is "experience.<id>". */
  path: string;
  /**
   * Translation key for the label: "lang", "summary", "sectionOrder", "person.<field>",
   * "<section>.<field>", "experience.bullet", "<section>.item" (added or removed)
   * and "<section>.order" (same items, other order).
   */
  labelKey: string;
  before: string;
  after: string;
};

export function diffCv(before: Cv, after: Cv): CvChange[] {
  const changes: CvChange[] = [];
  const compare = (path: string, labelKey: string, a: unknown, b: unknown) => {
    const [from, to] = [display(a), display(b)];
    if (from !== to) changes.push({ path, labelKey, before: from, after: to });
  };

  compare("lang", "lang", before.lang, after.lang);
  for (const key of Object.keys(after.person) as (keyof Cv["person"])[]) {
    compare(`person.${key}`, `person.${key}`, before.person[key], after.person[key]);
  }
  compare("summary", "summary", before.summary, after.summary);

  for (const section of itemSections) {
    const old: Item[] = before[section];
    const now: Item[] = after[section];
    for (const item of old) {
      if (!now.some((other) => other.id === item.id)) {
        changes.push({ path: `${section}.${item.id}`, labelKey: `${section}.item`, before: displayItem(item), after: "" });
      }
    }
    for (const item of now) {
      const path = `${section}.${item.id}`;
      const previous = old.find((other) => other.id === item.id);
      if (!previous) {
        changes.push({ path, labelKey: `${section}.item`, before: "", after: displayItem(item) });
        continue;
      }
      const oldFields = previous as unknown as Record<string, unknown>;
      for (const [field, value] of Object.entries<unknown>(item)) {
        if (field === "id") continue;
        if (field === "bullets") {
          for (const change of diffLines(oldFields.bullets as string[], value as string[])) {
            changes.push({ path: `${path}.bullets.${change.index}`, labelKey: `${section}.bullet`, before: change.before, after: change.after });
          }
        } else {
          compare(`${path}.${field}`, `${section}.${field}`, oldFields[field], value);
        }
      }
    }
    const keptBefore = old.filter((item) => now.some((other) => other.id === item.id));
    const keptAfter = now.filter((item) => old.some((other) => other.id === item.id));
    if (keptBefore.some((item, i) => item.id !== keptAfter[i]?.id)) {
      changes.push({
        path: section,
        labelKey: `${section}.order`,
        before: keptBefore.map(itemTitle).join(", "),
        after: keptAfter.map(itemTitle).join(", "),
      });
    }
  }

  compare("sectionOrder", "sectionOrder", before.sectionOrder, after.sectionOrder);
  return changes;
}

function display(value: unknown): string {
  return Array.isArray(value) ? value.join(", ") : String(value ?? "");
}

function displayItem(item: Item): string {
  return Object.entries<unknown>(item)
    .filter(([field]) => field !== "id")
    .map(([field, value]) => (field === "bullets" ? (value as string[]).join("\n") : display(value)))
    .filter(Boolean)
    .join("\n");
}

function itemTitle(item: Item): string {
  return display(Object.entries<unknown>(item).find(([field]) => field !== "id")?.[1]);
}

/** Keeps lines that did not change in place (longest common subsequence) and pairs up the rest. */
function diffLines(a: string[], b: string[]): { index: number; before: string; after: string }[] {
  const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const out: { index: number; before: string; after: string }[] = [];
  let removed: number[] = [];
  let added: number[] = [];
  const flush = () => {
    for (let k = 0; k < Math.max(removed.length, added.length); k++) {
      out.push({
        index: added[k] ?? removed[k],
        before: removed[k] === undefined ? "" : a[removed[k]],
        after: added[k] === undefined ? "" : b[added[k]],
      });
    }
    removed = [];
    added = [];
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      flush();
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) removed.push(i++);
    else added.push(j++);
  }
  flush();
  return out;
}
