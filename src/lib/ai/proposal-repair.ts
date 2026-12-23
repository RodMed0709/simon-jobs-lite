import { proposalSchema, type Operation } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { strings } from "../text";
import { copiedDuty, jobLeftOpen } from "./promotion";
import { changesNothing, inventedName, LEAKED_MARKUP, month } from "./proposal-rules";
import { mendPlaces, mendStructure } from "./structure-repair";
import { restoreBullets } from "./wording";

/**
 * Mends what can be mended without asking the model again: a list sent as text, code that leaked into the
 * reason, a rewrite that took credit, and an earlier job closed on another date than the promotion.
 * Null when there is nothing to mend.
 */
export function repairProposal(input: string, cv: Cv, said: string): string | null {
  let value;
  try {
    // Now and then an accent arrives escaped twice and would show as "atenci\\u00f3n".
    value = JSON.parse(input.replace(/\\\\u([0-9a-f]{4})/gi, "\\u$1"));
    if (typeof value?.operations === "string") value = { ...value, operations: JSON.parse(value.operations.replace(/\][^\]]*$/, "]")) };
    if (value?.operations) value = { ...value, operations: mendPlaces(value.operations) };
  } catch {
    return null;
  }
  if (typeof value?.reason === "string") value = { ...value, reason: value.reason.split(LEAKED_MARKUP)[0].trim() };
  const parsed = proposalSchema.safeParse(value);
  if (parsed.success) {
    let restored = false;
    const structured = mendStructure(parsed.data.operations, cv);
    const promotion = structured.find((operation) => operation.op === "addExperience");
    const operations = structured.flatMap((operation): Operation[] => {
      if (operation.op === "addExperience") {
        const bullets = operation.item.bullets.filter((bullet) => !copiedDuty(bullet, cv, said));
        return [{ ...operation, item: { ...operation.item, bullets } }];
      }
      if (operation.op !== "updateExperience") {
        // One line out of place does not spoil the rest, as long as there is a rest.
        const isSpare = parsed.data.operations.length > 1 && inventedName(operation, `${strings(cv).join("\n")}\n${said}`, said) !== null;
        return isSpare ? [] : [operation];
      }
      const job = cv.experience.find(({ id }) => id === operation.id);
      if (!job) return [operation];
      const patch = { ...operation.patch };
      if (patch.bullets) {
        const honest = restoreBullets(job.bullets, patch.bullets, said);
        restored ||= honest.some((bullet, i) => bullet !== patch.bullets![i]);
        patch.bullets = honest;
      }
      const start = promotion?.item.company === job.company ? promotion.item.start : "";
      if (start && patch.end && patch.end !== start && !said.toLowerCase().includes(month(patch.end))) patch.end = start;
      const mended = { ...operation, patch };
      return changesNothing(mended, cv) ? [] : [mended];
    });
    const open = jobLeftOpen(operations, cv, said);
    if (open) operations.push({ op: "updateExperience", id: open.id, patch: { end: open.end } });
    // The model explained what it wrote, not what was put back: its details no longer hold.
    const reason = restored ? parsed.data.reason.split(/[:;,(]|\.\s/)[0].trim() : parsed.data.reason;
    if (operations.length > 0) value = { ...parsed.data, reason, operations };
  }
  const repaired = JSON.stringify(value);
  return repaired === JSON.stringify(JSON.parse(input)) ? null : repaired;
}
