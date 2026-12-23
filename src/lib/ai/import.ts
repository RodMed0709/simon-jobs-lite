/** Sorts the text of an uploaded file into the sections of a CV. Keeps only contact details that are in the text. */

import { randomBytes, randomUUID } from "node:crypto";
import { generateText, NoObjectGeneratedError, Output, type LanguageModel, type LanguageModelUsage } from "ai";
import { z } from "zod";
import { cvSchema, langSchema, MAX_CUSTOM_SECTIONS, sectionKeys, type Cv, type CustomSection, type Lang, type SectionRef } from "../cv/schema";
import { isFixed, refOf } from "../cv/sections";
import { MODEL_TIMEOUT_MS, RequestError } from "./http";
import { joinPieces } from "./json-pieces";
import { plain, strings } from "../text";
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
  lang: z.enum([...langSchema.options, "other"]),
  person: z.object({ name: s, headline: s, email: s, phone: s, location: s, links: z.array(s) }),
  summary: s,
  experience: z.array(
    z.object({ role: s, company: s, location: s, start: s, end: s, bullets: z.array(s) }),
  ),
  education: z.array(z.object({ degree: s, school: s, start: s, end: s, details: s })),
  certifications: z.array(z.object({ name: s, issuer: s, date: s })),
  skills: z.array(z.object({ label: s, items: z.array(s) })),
  languages: z.array(z.object({ name: s, level: s })),
  custom: z.array(
    z.object({ title: s, entries: z.array(z.object({ title: s, subtitle: s, location: s, start: s, end: s, bullets: z.array(s) })) }),
  ),
  /** Fixed keys, and the title of each section in `custom`. */
  order: z.array(s),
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
export function toCv(extracted: Extraction, text: string, lang: Lang): Cv {
  const data = { ...extracted, skills: extracted.skills.filter(({ items }) => filled(items).length > 0) };
  const compact = (value: string) => value.toLowerCase().replace(/\s+/g, "");
  const source = compact(text);
  const inSource = (value: string) => (source.includes(compact(value)) ? value : "");

  const custom = toCustom(data.custom, text);
  const named = (name: string): SectionRef[] => {
    if (isFixed(name)) return [name];
    const section = custom.find(({ title }) => plain(title) === plain(name.trim()));
    return section ? [refOf(section)] : [];
  };
  // Under an unusual heading the model lists the heading and not the key, so what has content is added.
  const listed = [...new Set([...data.order.flatMap(named), ...sectionKeys.filter((key) => data[key].length > 0), ...custom.map(refOf)])];
  const seen = asInText(listed, data, custom, source);
  // Sections the text does not have stay available: the summary on top, the others at the end.
  const missing = sectionKeys.filter((key) => !seen.includes(key));
  const sectionOrder: SectionRef[] = [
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
    custom,
    headings: {},
    sectionOrder,
  } satisfies Cv);
}

/** "PROYECTOS" to "Proyectos", like the other titles of the page. */
const calm = (title: string) => (title.length > 4 && title === title.toUpperCase() ? title[0] + title.slice(1).toLowerCase() : title);

/** The model tends to answer with the usual order, so each section goes where its first entry is in the text. */
function asInText(order: SectionRef[], data: Extraction, custom: CustomSection[], source: string): SectionRef[] {
  const bare = (text: string) => plain(text).replace(/[^\p{L}\p{N}]/gu, "");
  const all = bare(source);
  const place = (ref: SectionRef) => {
    // A single skill or language can show up in any job, so the list is looked for whole.
    if (ref === "skills" || ref === "languages") {
      const list = ref === "skills" ? data.skills[0]?.items.slice(0, 3) : data.languages.slice(0, 1).flatMap(({ name, level }) => [name, level]);
      return list?.length ? all.indexOf(bare(list.join(""))) : -1;
    }
    // Schools show up in jobs too; the degree does not.
    if (ref === "education" && data.education[0]?.degree) return all.indexOf(bare(data.education[0].degree));
    const first = isFixed(ref) ? data[ref] : custom.find((section) => refOf(section) === ref)?.entries;
    const texts = typeof first === "string" ? [first] : strings({ ...(first?.[0] as object | undefined), id: undefined });
    const longest = texts.reduce((best, text) => (text.length > best.length ? text : best), "");
    return longest ? all.indexOf(bare(longest).slice(0, 60)) : -1;
  };
  const places = new Map(order.map((ref) => [ref, place(ref)]));
  // An empty section has no place of its own. With any other doubt, the model's order stays.
  const isEmpty = (ref: SectionRef) => isFixed(ref) && data[ref].length === 0;
  const full = order.filter((ref) => !isEmpty(ref));
  if (full.some((ref) => places.get(ref)! < 0)) return order;
  const inOrder = full.toSorted((a, b) => places.get(a)! - places.get(b)!);
  // Skills or languages before the summary are a sidebar, which is read first but goes along the main column.
  const main = inOrder.indexOf("summary");
  const isSidebar = inOrder.slice(0, Math.max(main, 0)).some((ref) => ref === "skills" || ref === "languages");
  const sorted = isSidebar ? [...inOrder.slice(main), ...inOrder.slice(0, main)] : inOrder;
  return order.map((ref) => (isEmpty(ref) ? ref : sorted.shift()!));
}

/** Sections with a heading of their own in the file. What is over the limits shows later among the omitted lines. */
function toCustom(sections: Extraction["custom"], text: string): CustomSection[] {
  const isOpen = (date: string) => new RegExp(`(?:since|from|desde|depuis|seit|ab|dal|da)\\s+${date.trim().replace(/[^\p{L}\p{N}\s]/gu, ".")}`, "iu").test(text);
  /** One date alone is when it was, not when it began, unless the text says "since". */
  const dates = ({ start, end }: { start: string; end: string }) => {
    const only = start.trim() === end.trim() || !end.trim() ? start : start.trim() ? "" : end;
    if (!only.trim()) return { start: fit(start, 40), end: fit(end, 40) };
    return isOpen(only) ? { start: fit(only, 40), end: "" } : { start: "", end: fit(only, 40) };
  };
  return sections
    .map((section) => ({
      id: newId(),
      title: calm(fit(section.title, 80)),
      entries: section.entries
        .map((entry) => ({
          id: newId(),
          title: fit(entry.title, 200),
          subtitle: fit(entry.subtitle, 200),
          location: fit(entry.location, 120),
          ...dates(entry),
          bullets: fitBullets(entry.bullets),
        }))
        .filter((entry) => entry.title || entry.subtitle || entry.bullets.length > 0)
        .slice(0, 20),
    }))
    .filter((section) => section.entries.length > 0)
    .slice(0, MAX_CUSTOM_SECTIONS);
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
    const whole = NoObjectGeneratedError.isInstance(error) ? extractionSchema.safeParse(joinPieces(error.text ?? "")) : null;
    if (!whole?.success || !NoObjectGeneratedError.isInstance(error) || !error.usage) throw error;
    return { output: whole.data, usage: error.usage };
  });
  return { cv: toCv(result.output, text, lang), usage: result.usage };
}
