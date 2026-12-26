/** Who pays for a request to the AI. Using the page needs no account: that is only asked for to download. */

import { langSchema, type Cv } from "../cv/schema";
import type { Payer } from "../limits";
import { sampleDoc } from "../state/sample";
import { accountsOn } from "./config";
import { services } from "./services";
import { openSession } from "./session";

/** Names in the made-up resume that no edit or translation needs to touch. */
const sampleMarks = new Set(
  langSchema.options.flatMap((lang) => {
    const { person, experience, education } = sampleDoc(lang).cv;
    return [person.email, ...experience.map((job) => job.company), ...education.map((study) => study.school)];
  }),
);

/**
 * The server does not store resumes, so it cannot know where one came from. Somebody who copies a made-up employer into
 * their own only gets the sample's allowance, which is the smaller one. See docs/ACCOUNTS.md.
 */
export function looksLikeSample(cv: Cv): boolean {
  return [cv.person.email, ...cv.experience.map((job) => job.company), ...cv.education.map((study) => study.school)].some((name) => sampleMarks.has(name));
}

/** `cv` is null when the request brings a file, which is never the sample. */
export async function whoPays(request: Request, cv: Cv | null): Promise<Payer> {
  if (!accountsOn()) return "open";
  try {
    const found = services();
    const session = found && (await openSession(request, found.store));
    if (session) return { account: session.id };
  } catch (error) {
    // The AI does not depend on accounts working: the address has its own limits.
    console.error(JSON.stringify({ event: "accounts_unavailable", reason: error instanceof Error ? error.name : "store" }));
  }
  return cv !== null && looksLikeSample(cv) ? "guest" : "address";
}
