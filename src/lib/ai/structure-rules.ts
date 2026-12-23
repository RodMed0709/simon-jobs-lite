/** What a change to the structure may not do, told to the model so it can correct it. */

import { applyOperations, OperationError } from "../cv/operations";
import type { Operation } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { allSections, findSection, isEmptySection, sectionTitle } from "../cv/sections";
import { buriedLast, rewrittenMove } from "./structure-repair";
import { inflatedBullet, lostBullet } from "./wording";

const options = (cv: Cv) => allSections(cv).map((ref) => `${ref} ("${sectionTitle(cv, ref)}")`).join(", ");

function explain(error: OperationError, op: Operation, cv: Cv): string {
  switch (error.code) {
    case "already_exists":
      return `The CV already has a section called "${error.detail}". Use addEntry to add to it, or showSection if it is hidden.`;
    case "does_not_fit":
      if (op.op === "removeSection") return "A fixed section cannot be removed. Use hideSection.";
      if (op.op === "addEntry") return `addEntry is only for the person's own sections. For "${error.detail}" use its own operation, such as addExperience or addLanguage.`;
      return `"${error.detail}" has no room for everything this says, and nothing may be lost. Move it to a section of the person's own, or tell the person why it does not fit.`;
    case "not_found":
      return `"${error.detail}" is not in the CV. Sections: ${options(cv)}. Items go by their id, and a line by its exact text.`;
    default:
      return `"${op.op}" does not fit in the CV: ${error.detail ?? "it goes over a limit"}.`;
  }
}

/** Follows the operations one by one, as they will apply. */
export function structureGap(operations: Operation[], original: Cv, said: string): string | null {
  const again = rewrittenMove(operations, original);
  if (again) return `This deletes "${again.remove.id}" and writes it again. Use moveItem with its id, so nothing changes on the way.`;
  let cv = original;
  /** The proposal takes that section out on purpose. */
  const leaves = (ref: string) => operations.some((op) => (op.op === "hideSection" || op.op === "removeSection") && findSection(original, op.section) === ref);
  for (const op of operations) {
    let next: Cv;
    try {
      next = applyOperations(cv, [op]);
    } catch (error) {
      if (error instanceof OperationError) return explain(error, op, cv);
      throw error;
    }
    if (JSON.stringify(next) === JSON.stringify(cv)) return `"${op.op}" changes nothing: the CV is already like that. Propose only real changes, or tell the person.`;
    if (op.op === "setSectionOrder") {
      const dropped = cv.sectionOrder.find((ref) => !next.sectionOrder.includes(ref) && !isEmptySection(cv, ref) && !leaves(ref));
      if (dropped) return `The new order leaves out "${dropped}", which would hide it. List every visible section, and use hideSection for the ones the person wants out.`;
    }
    const claim = inflated(op, cv, said);
    if (claim) return claim;
    cv = next;
  }
  const buried = buriedLast(operations, original);
  return buried && `"${buried}" was going last and now something is under it. Finish with a moveSection that puts it last.`;
}

/** The same care with verbs and lines that jobs have. */
function inflated(op: Operation, cv: Cv, said: string): string | null {
  const old = op.op === "updateEntry" ? (cv.custom.flatMap((section) => section.entries).find(({ id }) => id === op.id)?.bullets ?? []) : [];
  const written = op.op === "addEntry" ? [op.item.bullets] : op.op === "addSection" ? op.entries.map((entry) => entry.bullets) : op.op === "updateEntry" ? [op.patch.bullets ?? []] : [];
  if (written.flat().some((bullet) => !bullet.trim())) return "The proposal has an empty bullet. Leave it out.";
  for (const bullets of written) {
    const verb = inflatedBullet(old, bullets, said);
    if (verb) return `"${verb}" claims more responsibility than the person told you. Keep the original verb.`;
  }
  if (op.op === "updateEntry" && op.patch.bullets) {
    const dropped = lostBullet(old, op.patch.bullets, said);
    if (dropped) return `This would erase "${dropped}" and nobody asked for that. Send the complete list: every bullet the entry has now, plus the change.`;
  }
  return null;
}
