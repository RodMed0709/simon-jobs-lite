/** Translates a CV text by text. A translation that changes a figure, a name or a claim is retried, then left as it was. */

import { generateText, Output, type LanguageModel, type LanguageModelUsage } from "ai";
import { z } from "zod";
import { cvSchema, langSchema, type Cv, type Lang, type SectionKey } from "../cv/schema";
import { dataJson, MODEL_TIMEOUT_MS, RequestError } from "./http";
import { listsPapers } from "../advice/papers";
import { isCurrent } from "../cv/place";
import { englishNames, isFirstPair } from "../lang";
import { changesLanguage, languageIn } from "./language-names";
import { guessBetween } from "../verify/text";
import { RESPONSIBLE, translateInstructions } from "./prompts";
import { sameFigures } from "./figures";
import { inventedRank, inventedSize } from "./scale";
import { translateDate } from "./translate-dates";
import { dropsCharge, inflatesTranslation } from "./wording";

// One request may take several calls to the model, so this is half of what the chat accepts.
const MAX_CV_CHARS = 30_000;
const CHUNK_CHARS = 6000;
export { translateDate };
export const MAX_TRANSLATE_OUTPUT_TOKENS = 4000;
/** The first one, and two more for the texts that came back wrong. */
export const TRANSLATE_ROUNDS = 3;
/** Room for the reason that goes with a text sent again. */
const NOTE_BYTES = 200;

const requestSchema = z.object({ cv: cvSchema, to: langSchema });

export function parseTranslateRequest(body: unknown): { cv: Cv; to: Lang } {
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) throw new RequestError("bad_request");
  if (JSON.stringify(parsed.data.cv).length > MAX_CV_CHARS) throw new RequestError("too_large");
  return parsed.data;
}

type Field = { now?: true; isTitle?: true; /** "Bachelor in Business Administration" claims no authority. */ isDegree?: true; isLanguage?: true; /** A project name or a paper, which keep their language. */ isName?: true; text: string; max: number; set: (value: string) => void };

/**
 * The only texts the model sees. Ids, names, companies, schools, certifications, places and contact
 * data are never sent, so they cannot change.
 */
function translatableFields(cv: Cv): Field[] {
  const fields: Field[] = [];
  const add = <K extends string>(target: Record<K, string>, key: K, max: number, now?: true) => {
    if (/\p{L}/u.test(target[key])) {
      fields.push({ now, text: target[key], max, set: (value) => void (target[key] = value) });
    }
  };
  const addList = (list: string[], max: number, now?: true) =>
    list.forEach((_, i) => add(list as unknown as Record<string, string>, String(i), max, now));

  const addTitle = (target: Record<string, string>, key: string) => {
    const count = fields.length;
    add(target, key, 160);
    if (fields.length > count) fields[count].isTitle = true;
  };

  addTitle(cv.person as unknown as Record<string, string>, "headline");
  add(cv, "summary", 1500);
  for (const job of cv.experience) {
    addTitle(job as unknown as Record<string, string>, "role");
    addList(job.bullets, 600, isCurrent(job) || undefined);
  }
  for (const item of cv.education) {
    const count = fields.length;
    add(item, "degree", 200);
    if (fields.length > count) fields[count].isDegree = true;
    add(item, "details", 600);
  }
  for (const group of cv.skills) {
    add(group, "label", 80);
    addList(group.items, 80);
  }
  for (const item of cv.languages) {
    const count = fields.length;
    add(item, "name", 60);
    if (fields.length > count) fields[count].isLanguage = true;
    add(item, "level", 60);
  }
  for (const key of Object.keys(cv.headings) as SectionKey[]) add(cv.headings as Record<SectionKey, string>, key, 80);
  for (const section of cv.custom) {
    add(section, "title", 80);
    for (const entry of section.entries) {
      const count = fields.length;
      add(entry, "title", 200);
      if (fields.length > count) fields[count].isName = true;
      // A project with only one date is from then, not still going on.
      addList(entry.bullets, 600, (entry.end.trim() !== "" && isCurrent(entry)) || undefined);
      if (listsPapers(section)) for (const field of fields.slice(count)) field.isName = true;
    }
  }
  return fields;
}

const pick = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map(([match]) => match).sort();
const addresses = (text: string) =>
  pick(text, /[\w.+-]+@[\w-]+(?:\.[\w-]+)+|https?:\/\/[^\s,;)]+|\b(?:[\w-]+\.)+(?:com|org|net|io|dev|mx|edu|gob|gov|ai|app)\b(?:\/[^\s,;)]*)?|\b(?:[\w-]+\.)+(?:de|fr|it|pt|ch|at|be|br|eu)\/[^\s,;)]*/gi);
const same = (a: string[], b: string[]) => a.length === b.length && a.every((value, i) => value === b[i]);

const entriesOf = (cv: Cv) => cv.custom.flatMap((section) => section.entries);

/** Names in the CV that must read the same in any language. */
function knownNames(cv: Cv): string[] {
  return [
    cv.person.name,
    ...cv.experience.map((job) => job.company),
    ...cv.education.map((item) => item.school),
    ...cv.certifications.flatMap((item) => [item.name, item.issuer]),
    ...entriesOf(cv).map((entry) => entry.subtitle),
  ].filter((name) => name.length > 2);
}

/** Without the two languages, figures must be the same letter by letter. */
export function keepsFacts(source: string, translated: string, max: number, names: string[], from: Lang | null = null, to: Lang | null = null): boolean {
  return (
    translated.trim().length > 0 &&
    translated.length <= max &&
    sameFigures(source, translated, from, to) &&
    same(addresses(source), addresses(translated)) &&
    names.every((name) => !source.includes(name) || translated.includes(name))
  );
}

/** The text came back in the language it was in, reworded or not. Short texts and names give no clue, so they pass. */
export const isUntranslated = (source: string, translated: string, to: Lang, cvLang: Lang = to === "es" ? "en" : "es") => {
  // Only these two are possible, so words shared with a third language do not blur the answer.
  const [from, now] = [source, translated].map((text) => guessBetween(text, cvLang, to));
  return from !== null && from !== to && (now === from || translated.trim() === source.trim());
};

/**
 * "Daily cash register count" has no small word that gives its language away, so a copy of it looks like a name.
 * With the languages that came later those are asked for once more, and counted if they stay as they were.
 */
const looksCopied = (source: string, translated: string) => translated.trim() === source.trim() && /\s\p{Ll}{3}/u.test(source);

function chunk(items: { k: number; t: string; n?: string; now?: true }[]) {
  const chunks: (typeof items)[] = [];
  let size = Infinity;
  for (const item of items) {
    if (size + item.t.length > CHUNK_CHARS) {
      chunks.push([]);
      size = 0;
    }
    chunks.at(-1)!.push(item);
    size += item.t.length + 20;
  }
  return chunks;
}

const FACTS_NOTE = "A number, name or address changed. Copy them exactly, and write each figure the way the new language writes it.";

/** The most one round can send: how many calls and how many bytes in all. */
export function translationSize(cv: Cv): { calls: number; bytes: number } {
  const items = translatableFields(cv).map(({ text, now }, k) => ({ k, t: text, now }));
  const parts = chunk(items);
  return { calls: parts.length, bytes: parts.reduce((sum, part) => sum + Buffer.byteLength(dataJson(part)), items.length * NOTE_BYTES) };
}

const outputSchema = z.object({ items: z.array(z.object({ k: z.number(), t: z.string() })) });

/** A call that failed may have been billed without saying how much. */
const UNKNOWN_USAGE = { inputTokens: undefined, outputTokens: undefined } as LanguageModelUsage;

export type TranslateResult = {
  cv: Cv;
  usage: LanguageModelUsage[];
  /** How many texts stayed in the original language because their translation changed a fact. */
  restored: number;
};

export async function translateCv(
  model: LanguageModel,
  { cv: original, to }: { cv: Cv; to: Lang },
  signal?: AbortSignal,
): Promise<TranslateResult> {
  const cv = structuredClone(original);
  const names = knownNames(original);
  const from = original.lang;
  const usage: LanguageModelUsage[] = [];
  const timeout = AbortSignal.timeout(MODEL_TIMEOUT_MS);
  const abortSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;

  const fields = translatableFields(cv);
  const pending = new Set(fields.keys());
  const notes = new Map<number, string>();
  const isFirst = isFirstPair(from) && isFirstPair(to);
  const copied = new Set<number>();

  if (!isFirst) {
    fields.forEach((field, k) => {
      const name = field.isLanguage ? languageIn(field.text, from, to) : null;
      if (name === null) return;
      field.set(name);
      pending.delete(k);
    });
  }

  const translatePending = async () => {
    const items = [...pending].map((k) => ({ k, t: fields[k].text, n: notes.get(k), now: fields[k].now }));
    // Waits for every call, also when one fails: what they cost has to be counted.
    const calls = await Promise.allSettled(
      chunk(items).map(async (part) => {
        const result = await generateText({
          model,
          instructions: translateInstructions(to, from),
          prompt: `<cv_texts>\n${dataJson(part)}\n</cv_texts>`,
          output: Output.object({ schema: outputSchema }),
          temperature: 0,
          maxOutputTokens: MAX_TRANSLATE_OUTPUT_TOKENS,
          maxRetries: 1,
          abortSignal,
        }).catch((error: unknown) => {
          usage.push(UNKNOWN_USAGE);
          throw error;
        });
        usage.push(result.usage);
        const sent = new Set(part.map((item) => item.k));
        for (const { k, t } of result.output.items) {
          if (!sent.has(k) || !pending.has(k)) continue;
          if (!keepsFacts(fields[k].text, t, fields[k].max, names, from, to)) {
            notes.set(k, FACTS_NOTE);
            continue;
          }
          if (fields[k].isLanguage && changesLanguage(fields[k].text, t, from, to)) {
            notes.set(k, `"${t}" is another language. Name the same one.`);
            continue;
          }
          const wrong = (fields[k].isTitle && (inventedRank(t, fields[k].text) ?? inventedRank(fields[k].text, t))) || inventedSize(t, fields[k].text);
          if (wrong) {
            notes.set(k, `"${wrong}" is not the same in both. Keep ranks such as Staff, Senior or Principal exactly as they are.`);
            continue;
          }
          if (!fields[k].isDegree && inflatesTranslation(fields[k].text, t)) {
            notes.set(k, `"${t.slice(0, 80)}" claims more responsibility than the original. Use a plainer verb.`);
            continue;
          }
          if (!fields[k].isName && isUntranslated(fields[k].text, t, to, from)) {
            notes.set(k, `It came back in the original language. Write all of it in ${englishNames[to]}.`);
            continue;
          }
          if (!isFirst && !fields[k].isName && looksCopied(fields[k].text, t) && !names.includes(t.trim())) {
            const isSecond = copied.has(k);
            copied.add(k);
            notes.set(k, `It came back as it was. Write it in ${englishNames[to]} unless all of it is a name.`);
            if (!isSecond) continue;
          } else copied.delete(k);
          if (!fields[k].isTitle && dropsCharge(fields[k].text, t)) {
            notes.set(k, `The original says that the person answers for it. Say "${RESPONSIBLE[to]}".`);
            continue;
          }
          fields[k].set(t.trim());
          pending.delete(k);
        }
      }),
    );
    const failed = calls.find((call) => call.status === "rejected");
    if (failed) throw failed.reason;
  };

  await translatePending();
  // Two more tries for the few that changed a fact. If they fail, those keep the original text.
  for (let i = 1; i < TRANSLATE_ROUNDS && pending.size > 0; i++) await translatePending().catch(() => {});

  for (const item of [...cv.experience, ...cv.education, ...entriesOf(cv)]) {
    item.start = translateDate(item.start, to).slice(0, 40);
    item.end = translateDate(item.end, to).slice(0, 40);
  }
  for (const item of cv.certifications) item.date = translateDate(item.date, to).slice(0, 40);
  cv.lang = to;
  return { cv: cvSchema.parse(cv), usage, restored: new Set([...pending, ...copied]).size };
}
