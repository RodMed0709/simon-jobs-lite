/** The examples the pencil shows next to the chat box, sent as they are. One request each. */

import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { emptyCv, type Cv, type Lang } from "../src/lib/cv/schema";
import { examplesFor } from "../src/lib/state/examples";
import { messageText } from "../src/lib/state/chat";
import { sampleDoc } from "../src/lib/state/sample";
import { proposalIn, Talk } from "./talk";

/** A question, or the same thing without its mark. */
const ASKS = /\?|\b(tell me|I'd like to know|cuéntame|dime)\b/i;

/** Between them, these show every example. */
function resumes(lang: Lang): Cv[] {
  const bare = structuredClone(sampleDoc(lang).cv);
  bare.summary = "";
  bare.languages = [];
  bare.experience[1].bullets = [];
  return [sampleDoc(lang).cv, bare, emptyCv(lang)];
}

describe.each([["en", en], ["es", es]] as const)("examples in %s", (lang, t) => {
  const seen = new Set<string>();
  const cases = resumes(lang).flatMap((cv) =>
    examplesFor(cv, t.ideas).filter((text) => !seen.has(text) && seen.add(text)).map((text) => ({ text, cv })));

  it.each(cases)("$text", async ({ text, cv }) => {
    const talk = new Talk(structuredClone(cv), lang);
    const answer = await talk.say(text);
    const [words, proposal] = [messageText(answer), proposalIn(answer)];
    console.log(`\n> ${text}\n${words}\n${JSON.stringify(proposal?.operations ?? null)}`);
    const asks = [t.ideas.shorter, t.ideas.summary, t.ideas.skillsUp].every((own) => own !== text);
    if (asks) expect(words).toMatch(ASKS);
    else expect(proposal).toBeTruthy();
  });
});
