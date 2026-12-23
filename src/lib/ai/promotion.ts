import type { Operation } from "../cv/proposal";
import { isCurrent } from "../cv/place";
import type { Cv } from "../cv/schema";
import { plain } from "../text";

type Job = Cv["experience"][number];

const PROMOTED = /\b(ascend|ascens|promov|promoc|promot|nuevo puesto|new (?:title|position|role|job)|promu|promue|nouveau poste|bef[oö]rdert|bef[oö]rderung|neue (?:stelle|position|rolle)|novo cargo|promoss[oa]|promozion|nuov[oa] (?:ruolo|posizione|incarico))/i;

/** True when an edit would turn a past job into the new one, which erases what the person did before. */
export function overwritesJob(job: Job, patch: Partial<Job>, said: string): boolean {
  const changes = (key: "role" | "start") => Boolean(job[key].trim() && patch[key]?.trim() && patch[key] !== job[key]);
  return changes("role") && (changes("start") || PROMOTED.test(said));
}

/** After a promotion, the earlier job at the same company that the proposal forgot to close, and when it ended. */
export function jobLeftOpen(operations: Operation[], cv: Cv, said: string): { id: string; end: string } | null {
  if (!PROMOTED.test(said)) return null;
  for (const operation of operations) {
    if (operation.op !== "addExperience" || !operation.item.start.trim()) continue;
    const open = cv.experience.find((job) => job.company === operation.item.company && job.end.trim() !== "" && isCurrent(job));
    const closed = operations.some((other) => other.op === "updateExperience" && other.id === open?.id && other.patch.end);
    if (open && !closed) return { id: open.id, end: operation.item.start };
  }
  return null;
}

/** A duty of an earlier job copied into a new one: having done it before does not mean doing it now. */
export function copiedDuty(bullet: string, cv: Cv, said: string): boolean {
  const duty = plain(bullet).trim();
  return !plain(said).includes(duty) && cv.experience.some((job) => job.bullets.some((other) => plain(other).trim() === duty));
}

/** The job at the same company, still waiting for the person's decision, that a new promotion would build on. */
export function undecidedJob(operations: Operation[], pending: Operation[]): string | null {
  const jobs = (list: Operation[]) => list.flatMap((operation) => (operation.op === "addExperience" ? [operation.item] : []));
  const waiting = jobs(pending).find((old) => jobs(operations).some((job) => plain(job.company) === plain(old.company) && plain(job.role) !== plain(old.role)));
  return waiting?.role ?? null;
}
