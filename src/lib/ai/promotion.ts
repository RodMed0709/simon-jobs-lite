import type { Cv } from "../cv/schema";

type Job = Cv["experience"][number];

const PROMOTED = /\b(ascend|ascens|promov|promoc|promot|nuevo puesto|new (?:title|position|role|job))/i;

/** True when an edit would turn a past job into the new one, which erases what the person did before. */
export function overwritesJob(job: Job, patch: Partial<Job>, said: string): boolean {
  const changes = (key: "role" | "start") => Boolean(job[key].trim() && patch[key]?.trim() && patch[key] !== job[key]);
  return changes("role") && (changes("start") || PROMOTED.test(said));
}
