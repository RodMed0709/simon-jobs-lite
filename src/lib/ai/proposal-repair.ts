import { proposalSchema, type Operation } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { changesNothing, LEAKED_MARKUP, month } from "./proposal-rules";
import { restoreBullets } from "./wording";

/**
 * Mends what can be mended without asking the model again: a list sent as text, code that leaked into the
 * reason, a rewrite that took credit, and an earlier job closed on another date than the promotion.
 * Null when there is nothing to mend.
 */
export function repairProposal(input: string, cv: Cv, said: string): string | null {
  let value;
  try {
    value = JSON.parse(input);
    if (typeof value?.operations === "string") value = { ...value, operations: JSON.parse(value.operations) };
  } catch {
    return null;
  }
  if (typeof value?.reason === "string") value = { ...value, reason: value.reason.split(LEAKED_MARKUP)[0].trim() };
  const parsed = proposalSchema.safeParse(value);
  if (parsed.success) {
    const promotion = parsed.data.operations.find((operation) => operation.op === "addExperience");
    const operations = parsed.data.operations.flatMap((operation): Operation[] => {
      if (operation.op !== "updateExperience") return [operation];
      const job = cv.experience.find(({ id }) => id === operation.id);
      if (!job) return [operation];
      const patch = { ...operation.patch };
      if (patch.bullets) patch.bullets = restoreBullets(job.bullets, patch.bullets, said);
      const start = promotion?.item.company === job.company ? promotion.item.start : "";
      if (start && patch.end && patch.end !== start && !said.toLowerCase().includes(month(patch.end))) patch.end = start;
      const mended = { ...operation, patch };
      return changesNothing(mended, cv) ? [] : [mended];
    });
    if (operations.length > 0) value = { ...parsed.data, operations };
  }
  const repaired = JSON.stringify(value);
  return repaired === JSON.stringify(JSON.parse(input)) ? null : repaired;
}
