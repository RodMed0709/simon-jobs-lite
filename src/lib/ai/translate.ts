/** Translates a CV text by text. A translation that changes a figure, a name or a claim is retried, then left as it was. */

import { generateText, Output, type LanguageModel, type LanguageModelUsage } from "ai";
import { z } from "zod";
import { cvSchema, langSchema, type Cv, type Lang, type SectionKey } from "../cv/schema";
import { dataJson, MODEL_TIMEOUT_MS, RequestError } from "./http";
import { listsPapers } from "../advice/papers";
import { isCurrent } from "../cv/place";
import { guessLang } from "../verify/text";
import { translateInstructions } from "./prompts";
import { inventedRank, inventedSize } from "./scale";
import { dropsCharge, inflatesTranslation } from "./wording";

// One request may take several calls to the model, so this is half of what the chat accepts.
const MAX_CV_CHARS = 30_000;
const CHUNK_CHARS = 6000;
export const MAX_TRANSLATE_OUTPUT_TOKENS = 4000;

const requestSchema = z.object({ cv: cvSchema, to: langSchema });

export function parseTranslateRequest(body: unknown): { cv: Cv; to: Lang } {
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) throw new RequestError("bad_request");
  if (JSON.stringify(parsed.data.cv).length > MAX_CV_CHARS) throw new RequestError("too_large");
  return parsed.data;
}

type Field = { now?: true; isTitle?: true; /** A project name or a paper, which keep their language. */ isName?: true; text: string; max: number; set: (value: string) => void };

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
    add(item, "degree", 200);
    add(item, "details", 600);
  }
  for (const group of cv.skills) {
    add(group, "label", 80);
    addList(group.items, 80);
  }
  for (const item of cv.languages) {
    add(item, "name", 60);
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

const MONTHS: [es: string, en: string][] = [
  ["enero", "January"], ["febrero", "February"], ["marzo", "March"], ["abril", "April"],
  ["mayo", "May"], ["junio", "June"], ["julio", "July"], ["agosto", "August"],
  ["septiembre", "September"], ["octubre", "October"], ["noviembre", "November"], ["diciembre", "December"],
  ["ene", "Jan"], ["feb", "Feb"], ["mar", "Mar"], ["abr", "Apr"], ["may", "May"], ["jun", "Jun"],
  ["jul", "Jul"], ["ago", "Aug"], ["sep", "Sep"], ["oct", "Oct"], ["nov", "Nov"], ["dic", "Dec"],
];
const NOW: Record<Lang, RegExp> = {
  es: /^(actual|actualidad|actualmente|presente|al presente|a la fecha|hoy)$/i,
  en: /^(present|current|now|today|to date|ongoing)$/i,
};

/** "2+ years", "más de 2 años": an end that counts instead of naming a date. */
const COUNTED = /^(m[aá]s de |over |more than |casi |almost |nearly )?(\d+(?:[.,]\d+)?)\s*(\+?)\s*(a[nñ]os?|years?|yrs?|mes(?:es)?|months?)$/i;

function translateCount(date: string, to: Lang): string | null {
  const [, before, figure, plus, unit] = date.trim().match(COUNTED) ?? [];
  if (!figure) return null;
  const isYear = /^[ay]/i.test(unit);
  const words = to === "en" ? (isYear ? "year" : "month") : isYear ? "año" : "mes";
  const many = Number(figure.replace(",", ".")) !== 1 || plus ? (words === "mes" ? "es" : "s") : "";
  const start = !before ? "" : /^(?:casi|almost|nearly)/i.test(before) ? (to === "en" ? "almost " : "casi ") : to === "en" ? "more than " : "más de ";
  return `${start}${figure}${plus} ${words}${many}`;
}

/** Dates follow a fixed list of words, so no model touches them. */
export function translateDate(date: string, to: Lang): string {
  if (NOW[to === "en" ? "es" : "en"].test(date.trim())) return to === "en" ? "Present" : "Actual";
  const counted = translateCount(date, to);
  if (counted) return counted;
  const words = date.replace(/\p{L}+/gu, (word) => {
    const lower = word.toLowerCase();
    if (to === "en") {
      const pair = MONTHS.find(([es]) => es === lower) ?? (lower === "sept" ? MONTHS[20] : undefined);
      return pair ? pair[1] : word;
    }
    const pair = MONTHS.find(([, en]) => en.toLowerCase() === lower) ?? (lower === "sept" ? MONTHS[20] : undefined);
    if (!pair) return word;
    return word[0] === word[0].toUpperCase() ? pair[0][0].toUpperCase() + pair[0].slice(1) : pair[0];
  });
  return to === "en" ? words.replace(/(\p{L}) del? (?=\d{4})/gu, "$1 ") : words;
}

const pick = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map(([match]) => match).sort();
const numbers = (text: string) => pick(text, /\d+(?:[.,:/]\d+)*/g);
const addresses = (text: string) =>
  pick(text, /[\w.+-]+@[\w-]+(?:\.[\w-]+)+|https?:\/\/[^\s,;)]+|\b(?:[\w-]+\.)+(?:com|org|net|io|dev|mx|edu|gob|gov|ai|app)\b(?:\/[^\s,;)]*)?/gi);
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

export function keepsFacts(source: string, translated: string, max: number, names: string[]): boolean {
  return (
    translated.trim().length > 0 &&
    translated.length <= max &&
    same(numbers(source), numbers(translated)) &&
    same(addresses(source), addresses(translated)) &&
    names.every((name) => !source.includes(name) || translated.includes(name))
  );
}

/** The text came back in the language it was in, reworded or not. Short texts and names give no clue, so they pass. */
export const isUntranslated = (source: string, translated: string, to: Lang) => {
  const [from, now] = [guessLang(source), guessLang(translated)];
  return from !== null && from !== to && (now === from || translated.trim() === source.trim());
};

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

const outputSchema = z.object({ items: z.array(z.object({ k: z.number(), t: z.string() })) });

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
  const usage: LanguageModelUsage[] = [];
  const timeout = AbortSignal.timeout(MODEL_TIMEOUT_MS);
  const abortSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;

  const fields = translatableFields(cv);
  const pending = new Set(fields.keys());
  const notes = new Map<number, string>();

  const translatePending = async () => {
    const items = [...pending].map((k) => ({ k, t: fields[k].text, n: notes.get(k), now: fields[k].now }));
    await Promise.all(
      chunk(items).map(async (part) => {
        const result = await generateText({
          model,
          instructions: translateInstructions(to),
          prompt: `<cv_texts>\n${dataJson(part)}\n</cv_texts>`,
          output: Output.object({ schema: outputSchema }),
          temperature: 0,
          maxOutputTokens: MAX_TRANSLATE_OUTPUT_TOKENS,
          maxRetries: 1,
          abortSignal,
        });
        usage.push(result.usage);
        const sent = new Set(part.map((item) => item.k));
        for (const { k, t } of result.output.items) {
          if (!sent.has(k) || !pending.has(k)) continue;
          if (!keepsFacts(fields[k].text, t, fields[k].max, names)) {
            notes.set(k, "A number, name or address changed. Copy them exactly.");
            continue;
          }
          const wrong = (fields[k].isTitle && (inventedRank(t, fields[k].text) ?? inventedRank(fields[k].text, t))) || inventedSize(t, fields[k].text);
          if (wrong) {
            notes.set(k, `"${wrong}" is not the same in both. Keep ranks such as Staff, Senior or Principal exactly as they are.`);
            continue;
          }
          if (inflatesTranslation(fields[k].text, t)) {
            notes.set(k, `"${t.slice(0, 80)}" claims more responsibility than the original. Use a plainer verb.`);
            continue;
          }
          if (!fields[k].isName && isUntranslated(fields[k].text, t, to)) {
            notes.set(k, `It came back in the original language. Write all of it in ${to === "es" ? "Spanish" : "English"}.`);
            continue;
          }
          if (dropsCharge(fields[k].text, t)) {
            notes.set(k, `The original says that the person answers for it. Say ${to === "es" ? '"Soy responsable de"' : '"Responsible for"'}.`);
            continue;
          }
          fields[k].set(t.trim());
          pending.delete(k);
        }
      }),
    );
  };

  await translatePending();
  // Two more tries for the few that changed a fact. If they fail, those keep the original text.
  for (let i = 0; i < 2 && pending.size > 0; i++) await translatePending().catch(() => {});

  for (const item of [...cv.experience, ...cv.education, ...entriesOf(cv)]) {
    item.start = translateDate(item.start, to).slice(0, 40);
    item.end = translateDate(item.end, to).slice(0, 40);
  }
  for (const item of cv.certifications) item.date = translateDate(item.date, to).slice(0, 40);
  cv.lang = to;
  return { cv: cvSchema.parse(cv), usage, restored: pending.size };
}
