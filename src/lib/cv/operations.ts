import { placeByDate } from "./place";
import { operationSchema, type Operation } from "./proposal";
import { cvSchema, type Cv, type SectionKey } from "./schema";
import { applyStructure, shown, StructureError } from "./structure";

export type OperationErrorCode =
  /** The operation itself does not match its schema. */
  | "invalid_operation"
  /** It names an item that is not in that section. */
  | "not_found"
  /** A new section has the title of one that is already there. */
  | "already_exists"
  /** What moves has parts with no place in the other section. */
  | "does_not_fit"
  /** The CV would end up breaking the schema (too many items, for instance). */
  | "invalid_result";

export class OperationError extends Error {
  constructor(
    readonly code: OperationErrorCode,
    /** Position in the list of the operation that failed. */
    readonly index: number,
    /** What it was about: an id, a title, a line. */
    readonly detail?: string,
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
  const usedIds = new Set([
    ...itemSections.flatMap((section) => cv[section].map((item) => item.id)),
    ...cv.custom.flatMap((section) => [section.id, ...section.entries.map((entry) => entry.id)]),
  ]);
  const newId = (prefix: string): string => {
    let n = 1;
    while (usedIds.has(`${prefix}-${n}`)) n++;
    const id = `${prefix}-${n}`;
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

function applyOne(cv: Cv, op: Operation, index: number, newId: (prefix: string) => string): Cv {
  const add = <T extends Item>(section: ItemSection, list: T[], item: Omit<T, "id">, at: number): Cv => {
    const next = [...list];
    next.splice(at, 0, { ...item, id: newId(sectionPrefix[section]) } as T);
    return shown({ ...cv, [section]: next }, section);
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
      return add("experience", cv.experience, op.item, op.index || (placeByDate(cv.experience, op.item) ?? 0));
    case "updateExperience":
      return update("experience", cv.experience, op.id, op.patch);
    case "addEducation":
      return add("education", cv.education, op.item, op.index || (placeByDate(cv.education, op.item) ?? 0));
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
    default:
      try {
        return applyStructure(cv, op, newId);
      } catch (error) {
        throw error instanceof StructureError ? new OperationError(error.code, index, error.detail) : error;
      }
  }
}

function withoutUndefined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) as Partial<T>;
}
