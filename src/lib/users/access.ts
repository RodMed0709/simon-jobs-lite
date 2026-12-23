/** Who may use the AI once registration is on: a confirmed account with any resume, or anybody with the sample. */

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
 * The server does not store resumes, so it cannot know where one came from. This keeps an ordinary resume out of the
 * sample's allowance; somebody who copies a made-up employer into their own gets past it, and finds a few requests a
 * day on a budget apart. Registering is free and gives more. See docs/ACCOUNTS.md.
 */
export function looksLikeSample(cv: Cv): boolean {
  return [cv.person.email, ...cv.experience.map((job) => job.company), ...cv.education.map((study) => study.school)].some((name) => sampleMarks.has(name));
}

type Access = { ok: true; payer: Payer } | { ok: false; error: "needs_account"; status: 401 } | { ok: false; error: "model_error"; status: 503 };

/** `cv` is null when the request brings a file, which is never the sample. */
export async function whoAsks(request: Request, cv: Cv | null): Promise<Access> {
  if (!accountsOn()) return { ok: true, payer: "open" };
  const guest = cv !== null && looksLikeSample(cv);
  try {
    const found = services();
    if (!found) throw new Error("settings");
    const session = await openSession(request, found.store);
    if (session) return { ok: true, payer: { account: session.id } };
  } catch (error) {
    console.error(JSON.stringify({ event: "accounts_unavailable", reason: error instanceof Error ? error.name : "store" }));
    // The sample does not depend on accounts working.
    if (!guest) return { ok: false, error: "model_error", status: 503 };
  }
  return guest ? { ok: true, payer: "guest" } : { ok: false, error: "needs_account", status: 401 };
}
