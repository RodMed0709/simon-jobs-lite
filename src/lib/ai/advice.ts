/** Server side of the advice buttons: the tools that show a card, which one each button forces, and what a proposal may not take from outside. */

import { tool, type UIMessage } from "ai";
import { checkImprovements, checkMatch, checkPaths } from "../advice/check";
import { askSchema, cardSchemas, cardTools, improveSchema, matchSchema, pathsSchema, type Ask, type CardTool } from "../advice/schema";
import { borrowedWord, type Outside } from "../advice/words";
import type { Operation, Proposal } from "../cv/proposal";
import type { Cv, Lang } from "../cv/schema";
import { plain, strings } from "../text";
import { nameGap } from "./names";
import { asksForPresent } from "./present";
import { heirs } from "./wording";
import { canBeWritten, needsAnswer, shineGap } from "./shine";

const parts = (messages: UIMessage[]) => messages.flatMap((message) => message.parts);

function askIn(part: UIMessage["parts"][number]): Ask | null {
  if (part.type !== "data-ask") return null;
  const parsed = askSchema.safeParse((part as { data?: unknown }).data);
  return parsed.success ? parsed.data : null;
}

/** The rough lines and answers that "Make it shine" sends are the person's own words, though a button sends them. */
export const wordsInAsk = (message: UIMessage): string[] =>
  message.parts.map(askIn).flatMap((ask) => (ask?.kind === "shine" ? [ask.text, ...(ask.answer ? [ask.answer] : [])] : []));

/** True for messages sent by a button: their words are ours, not the person's. */
export const isAsk = (message: UIMessage) => message.parts.some((part) => part.type === "data-ask");

/** What the last message asked for, if a button sent it. */
export function currentAsk(messages: UIMessage[]): Ask | null {
  const last = messages.at(-1);
  return last?.role === "user" ? (last.parts.map(askIn).find((ask) => ask !== null) ?? null) : null;
}

/** The match card was just shown: the browser sent the talk back for the proposal that follows it. */
export const isAfterMatch = (messages: UIMessage[]) => messages.at(-1)?.role === "assistant" && messages.at(-1)!.parts.at(-1)?.type === "tool-matchJob";

const FORCED = { job: "matchJob", improve: "suggestImprovements", career: "showPaths" } as const;

/** A small model may answer a button with a question. Forcing the tool makes the card certain. */
export function toolFor(messages: UIMessage[]) {
  const ask = currentAsk(messages);
  if (ask?.kind === "shine") return needsAnswer(ask) ? ("none" as const) : canBeWritten(ask) ? { type: "tool" as const, toolName: "proposeChanges" as const } : ("auto" as const);
  const toolName: CardTool | "proposeChanges" | null = isAfterMatch(messages) ? "proposeChanges" : ask && ask.kind !== "fix" ? FORCED[ask.kind] : null;
  return toolName ? { type: "tool" as const, toolName } : ("auto" as const);
}

/** These run here, unlike proposeChanges, because all they do is check the card before it is shown. */
export function cardToolsFor(cv: Cv, said: string) {
  return {
    matchJob: tool({
      description: "Show what a job ad asks for next to what the CV proves. Only for a text inside <job_ad>.",
      inputSchema: matchSchema,
      execute: async (card) => checkMatch(card, cv, said),
    }),
    suggestImprovements: tool({
      description: "Show 3 to 5 recommendations for this CV, the most important first. Call it when the person asks what to improve in general.",
      inputSchema: improveSchema,
      execute: async (card) => {
        const { items } = checkImprovements(card, cv);
        const useful = items.filter(({ title }) => !asksForPresent(title, cv));
        return { items: useful.length > 0 ? useful : items };
      },
    }),
    showPaths: tool({
      description: "Show 2 or 3 directions this person's working life could take. Call it when they ask about their career, what to study or which jobs they could aim for.",
      inputSchema: pathsSchema,
      execute: async (card) => checkPaths(card, cv),
    }),
  };
}

const TEXT = String.raw`"((?:[^"\\]|\\.)*)"`;
const ITEM = new RegExp(String.raw`"title"\s*:\s*${TEXT}\s*,\s*"why"\s*:\s*${TEXT}\s*,\s*"quote"\s*:([\s\S]*?)"needs"\s*:\s*"(change|fact)"`, "g");

/** On long CVs the quote comes with pieces of raw JSON that break the list. The rest of each item is fine, so only a broken quote is lost. */
function readItems(list: string): unknown[] {
  const text = (raw: string) => {
    try {
      const value: unknown = JSON.parse(raw);
      return typeof value === "string" ? value : "";
    } catch {
      return "";
    }
  };
  return [...list.matchAll(ITEM)]
    .map(([, title, why, quote, needs]) => ({ title: text(`"${title}"`), why: text(`"${why}"`), quote: text(quote.trim().replace(/,$/, "")).slice(0, 400), needs }))
    .slice(0, 5);
}

function readList(tool: string, inner: string): unknown {
  try {
    return JSON.parse(inner);
  } catch (error) {
    if (tool === "suggestImprovements") return readItems(inner);
    throw error;
  }
}

/** Haiku sometimes sends a list as text. Null when that was not the problem. */
export function repairCard(toolName: string, input: string): string | null {
  if (!cardTools.includes(toolName as CardTool)) return null;
  try {
    const value = JSON.parse(input) as Record<string, unknown>;
    const mended = Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, typeof inner === "string" ? readList(toolName, inner) : inner]));
    return cardSchemas[toolName as CardTool].safeParse(mended).success ? JSON.stringify(mended) : null;
  } catch {
    return null;
  }
}

/** Texts of the talk that are nobody's facts: ads, and ideas of the pencil about what is missing. */
function outsideTexts(messages: UIMessage[]): Outside[] {
  return parts(messages).flatMap((part): Outside[] => {
    const ask = askIn(part);
    if (ask?.kind === "job") return [{ text: ask.ad }];
    if (ask?.kind === "fix") return [{ text: ask.what, concreteOnly: true }];
    const output = "output" in part ? part.output : null;
    if (part.type === "tool-matchJob") {
      const card = matchSchema.safeParse(output);
      // Also the ones it takes for met: they are the words of the ad, in the language of the CV when the ad is in another.
      return card.success ? card.data.requirements.map(({ what }) => ({ text: what })) : [];
    }
    if (part.type === "tool-showPaths") {
      const card = pathsSchema.safeParse(output);
      return card.success ? card.data.paths.map((path) => ({ text: strings([path.role, path.missing, path.learn]).join(". ") })) : [];
    }
    return [];
  });
}

/** Texts a proposal would write that the CV does not have yet. */
function newTexts(operation: Operation, cv: Cv): string[] {
  const old = new Set(strings({ ...cv, sectionOrder: [] }));
  const written = () => {
    if ("item" in operation) return operation.item;
    if ("patch" in operation) return operation.patch;
    if (operation.op === "addSection") return [operation.title, operation.entries];
    if (operation.op === "renameSection") return operation.title;
    return operation.op === "setSummary" ? operation.value : null;
  };
  return strings(written()).filter((text) => !old.has(text));
}

/** Changes a button never asks for: other titles or employers, and deleting. */
const ERASES = new Set<Operation["op"]>(["removeItem", "removeEntry", "removeSection", "hideSection"]);

function overreach(operation: Operation, cv: Cv, said: string): string | null {
  if (ERASES.has(operation.op)) return "Do not delete anything: nobody asked for that. Put what matters first instead.";
  const repeated = operation.op === "updateSkillGroup" && operation.patch.items ? skillFromElsewhere(cv, operation.id, operation.patch.items) : null;
  if (repeated) return `"${repeated}" is already in another group. Leave each skill in its group and only change the order.`;
  if (operation.op === "updateSkillGroup" && operation.patch.items) {
    const kept = new Set(cv.skills.flatMap(({ id, items }) => (id === operation.id ? operation.patch.items! : items)).map(plain));
    const gone = cv.skills.find(({ id }) => id === operation.id)?.items.find((item) => !kept.has(plain(item)));
    if (gone) return `The skill "${gone}" would be lost. Keep every skill and only change the order.`;
  }
  if (operation.op === "moveBullet" && operation.from !== operation.to) return "Leave each achievement in the job where it happened.";
  const borrowed = (operation.op === "updateExperience" || operation.op === "updateEntry") && operation.patch.bullets ? bulletFromElsewhere(cv, operation.id, operation.patch.bullets) : null;
  if (borrowed) return `"${borrowed}" happened in another job. Leave each achievement in the job where it happened.`;
  if ("item" in operation && "bullets" in operation.item) {
    const made = bulletFromNowhere([], operation.item.bullets, said);
    if (made) return `Nobody said "${made}". Take it out: only reorder and reword what each job has.`;
  }
  if (!("patch" in operation)) return null;
  const before =
    operation.op === "setPerson"
      ? cv.person
      : operation.op === "updateExperience"
        ? cv.experience.find(({ id }) => id === operation.id)
        : operation.op === "updateEntry"
          ? cv.custom.flatMap(({ entries }) => entries).find(({ id }) => id === operation.id)
          : null;
  if (!before) return null;
  const bullets = "bullets" in operation.patch ? operation.patch.bullets : undefined;
  if (bullets && "bullets" in before && bullets.length < before.bullets.length) return "Do not leave any bullet out: send all of them and only change the order or the wording.";
  const made = bullets && "bullets" in before ? bulletFromNowhere(before.bullets, bullets, said) : null;
  if (made) return `Nobody said "${made}". Take it out: only reorder and reword the bullets the job has.`;
  for (const field of ["headline", "role", "company", "title", "subtitle"] as const) {
    const [old, next] = [before, operation.patch].map((value) => (value as Record<string, unknown>)[field]);
    if (typeof next === "string" && next !== old && !plain(said).includes(plain(next))) return `Do not change "${old}" to "${next}": titles and employers stay as the person wrote them.`;
  }
  return null;
}

/** Words that carry no claim: they join the ones that do. */
const FILLER = /^(?:exper|currently|actual|where|donde|about|sobre|desde|since|tambien|have|with|para|that|this|como|from|tengo|estoy|years|anos|erfahr|derzeit|aktuell|actuel|atual|attual|depuis|esperienz)|^(?:avec|pour|dans|chez|plus|seit|nicht|sowie|eine[rmns]?|uber|tenho|estou|onde|mais|sono|come|dove|dell[aeo]|nell[aeo]|dall[aeo]|anni|jahren?|annees?)(?![\p{L}\p{N}])/u;
const contentWords = (text: string) => (plain(text).match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((word) => !FILLER.test(word)).map((word) => word.slice(0, 5));

/** The first sentence that talks mostly about things nobody said: "led operational improvements in a retail environment". */
export function looseSentence(text: string, known: string): string | null {
  const have = new Set(contentWords(known));
  const isLoose = (sentence: string) => {
    const words = contentWords(sentence);
    return words.length > 2 && words.filter((word) => have.has(word)).length * 2 < words.length;
  };
  return text.split(/(?<=[.!?])\s+/).find(isLoose) ?? null;
}

/** A skill that already sits in another group of the CV. */
export function skillFromElsewhere(cv: Cv, group: string, items: string[]): string | null {
  const own = new Set((cv.skills.find(({ id }) => id === group)?.items ?? []).map(plain));
  const others = new Set(cv.skills.filter(({ id }) => id !== group).flatMap((other) => other.items.map(plain)));
  return items.find((item) => !own.has(plain(item)) && others.has(plain(item))) ?? null;
}

/** An achievement that belongs to another job or entry of the CV, copied as it was or reworded. */
export function bulletFromElsewhere(cv: Cv, id: string, bullets: string[]): string | null {
  const places = [...cv.experience, ...cv.custom.flatMap(({ entries }) => entries)];
  const own = places.find((place) => place.id === id)?.bullets ?? [];
  const others = places.filter((place) => place.id !== id).flatMap((place) => place.bullets);
  const likeness = (bullet: string, other: string) => {
    if (plain(bullet) === plain(other)) return 1;
    const [words, theirs] = [new Set(contentWords(bullet)), new Set(contentWords(other))];
    // "neue" and "neuer" are one word: short ones are not cut, so their endings show.
    const shared = [...words].filter((word) => [...theirs].some((other) => word.startsWith(other) || other.startsWith(word))).length;
    return shared < 2 ? 0 : shared / Math.min(words.size, theirs.size);
  };
  const closest = (bullet: string, list: string[]) => Math.max(0, ...list.map((other) => likeness(bullet, other)));
  return bullets.find((bullet) => closest(bullet, others) >= 0.6 && closest(bullet, others) > closest(bullet, own)) ?? null;
}

/**
 * A bullet that comes from no other of its job: "I control stock in daily operations", made out of a skill of the list.
 * A match only reorders and rewords, so what is new needs words the person used about that job or in the chat.
 */
export function bulletFromNowhere(before: string[], after: string[], said: string): string | null {
  const taken = new Set(heirs(before, after));
  const have = new Set(contentWords([...before, said].join("\n")));
  return after.find((bullet, index) => {
    if (taken.has(index)) return false;
    const words = contentWords(bullet);
    return words.filter((word) => have.has(word)).length * 2 <= words.length;
  }) ?? null;
}

const knownTexts = (cv: Cv, said: string) => `${strings({ ...cv, sectionOrder: [] }).join("\n")}\n${said}`;

/** A sentence for the person that names something of the ad as if it were theirs. */
export const namesOutside = (text: string, cv: Cv, said: string, messages: UIMessage[]) => borrowedWord([text], knownTexts(cv, said), outsideTexts(messages)) !== null;

/** For when the reason of the model names what may not go in, or what was taken out. */
export const OWN_REASON: Record<Lang, string> = {
  es: "Puse primero lo que ya tienes y más cuenta aquí.",
  en: "I put first what you already have that matters most here.",
  fr: "J'ai mis en premier ce que tu as déjà et qui compte le plus ici.",
  de: "Ich habe nach vorne gestellt, was du schon hast und was hier am meisten zählt.",
  pt: "Coloquei primeiro o que você já tem e que mais importa aqui.",
  it: "Ho messo per primo quello che hai già e che qui conta di più.",
};

/** "1,200" is one figure. */
const figures = (text: string): string[] => text.match(/\d+(?:[.,]\d+)*/g) ?? [];

/** What a proposal claims or erases on its own, when the talk has an ad or advice in it. */
export function claimGap({ reason, operations }: Proposal, cv: Cv, said: string, messages: UIMessage[]): string | null {
  const known = knownTexts(cv, said);
  const given = new Set(figures(known));
  const outside = outsideTexts(messages);
  const isOurs = isAfterMatch(messages) || currentAsk(messages) !== null;
  for (const operation of operations) {
    const word = borrowedWord(newTexts(operation, cv), known, outside);
    if (word) return `"${word}" is not in the CV and the person never said it. Take it out of the CV and of the reason, and work only with what the CV has.`;
    const figure = isOurs ? (newTexts(operation, cv).flatMap(figures).find((value) => !given.has(value)) ?? null) : null;
    if (figure) return `Nobody gave the figure ${figure}. Do not count years of experience or anything else: leave the figure out.`;
    const loose = isOurs && operation.op === "setSummary" ? looseSentence(operation.value, known) : null;
    if (loose) return `"${loose}" says things nobody told you. Write the summary only with the jobs, tasks and skills of the CV.`;
    const wrong = isOurs ? overreach(operation, cv, said) : null;
    if (wrong) return wrong;
  }
  if (isAfterMatch(messages) && !Object.values(OWN_REASON).includes(reason) && namesOutside(reason, cv, said, messages)) {
    return "The reason names something the person does not have. Say only what you put first.";
  }
  return null;
}

/** What is wrong with a proposal when the talk has an ad or advice in it. */
export function outsideGap(proposal: Proposal, cv: Cv, said: string, messages: UIMessage[]): string | null {
  const ask = currentAsk(messages);
  const isOurs = isAfterMatch(messages) || ask !== null;
  const beyond = ask?.kind === "shine" ? shineGap(proposal.operations, cv, ask) : null;
  if (beyond) return beyond;
  return claimGap(proposal, cv, said, messages) ?? (isOurs ? (proposal.operations.map((operation) => nameGap(operation, cv)).find(Boolean) ?? null) : null);
}
