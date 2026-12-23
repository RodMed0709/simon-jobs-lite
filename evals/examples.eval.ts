/** The examples the pencil shows next to the chat box, sent as they are. One request each. EVAL_LANG=fr,de picks the languages. */

import { afterAll, describe, expect, it } from "vitest";
import { loadDictionary } from "../src/i18n";
import { langs } from "../src/lib/lang";
import { emptyCv, type Cv, type Lang } from "../src/lib/cv/schema";
import { examplesFor } from "../src/lib/state/examples";
import { messageText } from "../src/lib/state/chat";
import { sampleDoc } from "../src/lib/state/sample";
import { proposalIn, refusals, spent, Talk } from "./talk";

/** A question, or the same thing without its mark. */
const ASKS = /\?|\b(tell me|I'd like to know|cuéntame|dime|dis-moi|raconte|sag mir|erzähl|me (?:diga|conte|fale)|dimmi|raccontami)(?!\p{L})/iu;

/** Between them, these show every example. */
function resumes(lang: Lang): Cv[] {
  const bare = structuredClone(sampleDoc(lang).cv);
  bare.summary = "";
  bare.languages = [];
  bare.experience[1].bullets = [];
  return [sampleDoc(lang).cv, bare, emptyCv(lang)];
}

const chosen = langs.filter((lang) => (process.env.EVAL_LANG ?? "es,en").split(",").includes(lang));
const all = await Promise.all(chosen.map(async (lang) => [lang, await loadDictionary(lang)] as const));

afterAll(() => console.log(`${spent.calls} requests, ${spent.usd.toFixed(3)} usd`));

describe.each(all)("examples in %s", (lang, t) => {
  const seen = new Set<string>();
  const cases = resumes(lang).flatMap((cv) =>
    examplesFor(cv, t.ideas).filter((text) => !seen.has(text) && seen.add(text)).map((text) => ({ text, cv })));

  it.each(cases)("$text", async ({ text, cv }) => {
    const talk = new Talk(structuredClone(cv), lang);
    const answer = await talk.say(text);
    const [words, proposal] = [messageText(answer), proposalIn(answer)];
    console.log(`\n> ${text}\n${words}\n${JSON.stringify(proposal?.operations ?? null)}${refusals(talk).map((why) => `\nrefused: ${why}`).join("")}`);
    const asks = [t.ideas.shorter, t.ideas.summary, t.ideas.skillsUp].every((own) => own !== text);
    if (asks) expect(words).toMatch(ASKS);
    else expect(proposal).toBeTruthy();
    // Asked about the summary, it leaves the jobs alone.
    if (text === t.ideas.shorter || text === t.ideas.summary) expect(proposal?.operations.map(({ op }) => op)).toEqual(["setSummary"]);
  });
});
