/** Sorts the text of an uploaded file into the sections of a CV. Keeps only contact details that are in the text. */

import { randomBytes, randomUUID } from "node:crypto";
import { generateText, NoObjectGeneratedError, Output, type LanguageModel, type LanguageModelUsage } from "ai";
import { z } from "zod";
import { cvSchema, langSchema, sectionKeys, sectionKeySchema, type Cv, type Lang, type SectionKey } from "../cv/schema";
import { MODEL_TIMEOUT_MS, RequestError } from "./http";
import { importInstructions } from "./prompts";

export const MAX_IMPORT_CHARS = 30_000;
export const MAX_IMPORT_OUTPUT_TOKENS = 8000;

const requestSchema = z.object({ text: z.string(), lang: langSchema });

export function parseImportRequest(body: unknown): { text: string; lang: Lang } {
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success || !parsed.data.text.trim()) throw new RequestError("bad_request");
  if (parsed.data.text.length > MAX_IMPORT_CHARS) throw new RequestError("too_large");
  return parsed.data;
}

// No length limits here: a long field should be fitted by code, not fail the whole import.
const s = z.string();
const extractionSchema = z.object({
  lang: z.enum(["es", "en", "other"]),
  person: z.object({ name: s, headline: s, email: s, phone: s, location: s, links: z.array(s) }),
  summary: s,
  experience: z.array(
    z.object({ role: s, company: s, location: s, start: s, end: s, bullets: z.array(s) }),
  ),
  education: z.array(z.object({ degree: s, school: s, start: s, end: s, details: s })),
  certifications: z.array(z.object({ name: s, issuer: s, date: s })),
  skills: z.array(z.object({ label: s, items: z.array(s) })),
  languages: z.array(z.object({ name: s, level: s })),
  order: z.array(sectionKeySchema),
});
export type Extraction = z.infer<typeof extractionSchema>;

const newId = () => randomUUID().slice(0, 8);
const fit = (value: string, max: number) => value.trim().slice(0, max).trim();
const filled = (values: string[]) => values.map((value) => value.trim()).filter(Boolean);

/** Cuts long text at a sentence or word end, so nothing is lost. */
function split(value: string, max: number): string[] {
  const pieces: string[] = [];
  let rest = value.trim();
  while (rest.length > max) {
    const head = rest.slice(0, max);
    const sentence = Math.max(head.lastIndexOf(". "), head.lastIndexOf("; ")) + 1;
    const cut = sentence > max / 3 ? sentence : head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : max;
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return rest ? [...pieces, rest] : pieces;
}

/** Joins the shortest neighbours when there are more bullets than a job can hold. */
export function fitBullets(bullets: string[], maxCount = 20, maxLength = 600): string[] {
  const result = filled(bullets).flatMap((bullet) => split(bullet, maxLength));
  while (result.length > maxCount) {
    let best = 0;
    for (let i = 1; i < result.length - 1; i++) {
      if (result[i].length + result[i + 1].length < result[best].length + result[best + 1].length) best = i;
    }
    const joined = `${result[best]}${/[.;:!?]$/.test(result[best]) ? "" : "."} ${result[best + 1]}`;
    if (joined.length > maxLength) return result.slice(0, maxCount);
    result.splice(best, 2, joined);
  }
  return result;
}

/** Turns the model's answer into a CV: fits the limits, assigns ids and drops contact data not in the text. */
export function toCv(data: Extraction, text: string, lang: Lang): Cv {
  const compact = (value: string) => value.toLowerCase().replace(/\s+/g, "");
  const source = compact(text);
  const inSource = (value: string) => (source.includes(compact(value)) ? value : "");

  const seen = [...new Set(data.order)];
  // Sections the text does not have stay available: the summary on top, the others at the end.
  const missing = sectionKeys.filter((key) => !seen.includes(key));
  const sectionOrder: SectionKey[] = [
    ...missing.filter((key) => key === "summary"),
    ...seen,
    ...missing.filter((key) => key !== "summary"),
  ];

  return cvSchema.parse({
    lang: data.lang === "other" ? lang : data.lang,
    person: {
      name: fit(data.person.name, 120),
      headline: fit(inSource(data.person.headline), 160),
      email: fit(inSource(data.person.email), 160),
      phone: fit(inSource(data.person.phone), 60),
      location: fit(data.person.location, 120),
      links: filled(data.person.links).filter((link) => inSource(link) && link.length <= 200).slice(0, 6),
    },
    summary: fit(data.summary, 1500),
    experience: data.experience.slice(0, 30).map((job) => ({
      id: newId(),
      role: fit(job.role, 160),
      company: fit(job.company, 160),
      location: fit(job.location, 120),
      start: onlyDate(job.start, job.end),
      end: fit(job.end, 40),
      bullets: fitBullets(job.bullets),
    })),
    education: data.education.slice(0, 15).map((item) => ({
      id: newId(),
      degree: fit(item.degree, 200),
      school: fit(item.school, 200),
      start: onlyDate(item.start, item.end),
      end: fit(item.end, 40),
      details: fit(item.details, 600),
    })),
    certifications: data.certifications.slice(0, 30).map((item) => ({
      id: newId(),
      name: fit(item.name, 200),
      issuer: fit(item.issuer, 160),
      date: fit(item.date, 40),
    })),
    skills: data.skills.slice(0, 12).map((group) => ({
      id: newId(),
      label: fit(group.label, 80),
      items: filled(group.items).slice(0, 40).map((item) => fit(item, 80)),
    })),
    languages: data.languages.slice(0, 12).map((item) => ({
      id: newId(),
      name: fit(item.name, 60),
      level: fit(item.level, 60),
    })),
    sectionOrder,
  } satisfies Cv);
}

/** A CV that gives one year gets one year, not "2016 - 2016". */
function onlyDate(start: string, end: string): string {
  return start.trim() === end.trim() ? "" : fit(start, 40);
}

export async function importCv(
  model: LanguageModel,
  { text, lang }: { text: string; lang: Lang },
  signal?: AbortSignal,
): Promise<{ cv: Cv; usage: LanguageModelUsage }> {
  const tag = `cv_text_${randomBytes(6).toString("hex")}`;
  const timeout = AbortSignal.timeout(MODEL_TIMEOUT_MS);
  const result = await generateText({
    model,
    instructions: importInstructions,
    prompt: `<${tag}>\n${text}\n</${tag}>`,
    output: Output.object({ schema: extractionSchema }),
    temperature: 0,
    maxOutputTokens: MAX_IMPORT_OUTPUT_TOKENS,
    maxRetries: 1,
    abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  }).catch((error: unknown) => {
    // The answer ran out of room: the CV is too long, not broken.
    if (NoObjectGeneratedError.isInstance(error) && error.finishReason === "length") throw new RequestError("too_large");
    throw error;
  });
  return { cv: toCv(result.output, text, lang), usage: result.usage };
}
