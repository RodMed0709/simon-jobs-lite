/** What the pencil says about the CV on its cards is checked here, against the CV. No model involved. */

import { isCurrent } from "../cv/place";
import type { Cv } from "../cv/schema";
import { plain, strings } from "../text";
import { asksForPapers, papersIn } from "./papers";
import type { Improvements, Match, Paths } from "./schema";
import { concreteWords, missingWord } from "./words";

const squash = (text: string) => ` ${(plain(text).match(/[\p{L}\p{N}+#%]+/gu) ?? []).join(" ")} `;

/** The CV as separate entries, each one a list of its texts, without ids. */
function entries(cv: Cv): string[][] {
  const { summary, person, experience, education, certifications, skills, languages, custom } = cv;
  return [[summary], ...[person, ...experience, ...education, ...certifications, ...skills, ...languages, ...custom.flatMap((section) => section.entries)].map((item) => strings({ ...item, id: undefined }))].map(
    (texts) => texts.map(squash).filter((text) => text.trim()),
  );
}

/** The text is in the CV: whole in one field, or field by field in one entry ("Cashier, La Goma"). */
export function isQuoted(cv: Cv, quote: string): boolean {
  const all = squash(quote);
  if (!/[\p{L}\p{N}]{2}/u.test(all)) return false;
  const parts = quote.split(/[,;|()\n]|\s[-–—]\s/).map(squash).filter((part) => part.trim());
  return entries(cv).some((texts) => texts.some((text) => text.includes(all)) || parts.every((part) => texts.some((text) => text.includes(part))));
}

const YEARS = /(\d+)\s*(?:\+|o m[aá]s|or more|ou mais|ou plus|oder mehr|o pi[uù])?\s*(?:a[nñ]os?|years?|ans(?!\p{L})|ann[eé]es?|jahre?n?|ann[oi])/iu;

/** Years between the first and the last date of any job. Rough on purpose: it only stops claims far from the CV. */
function yearsWorked(cv: Cv, now: Date): number {
  const years = cv.experience.flatMap(({ start, end }) => [start, end].flatMap((date) => date.match(/(?:19|20)\d{2}/g) ?? []).map(Number));
  if (years.length === 0) return 0;
  const isWorking = cv.experience.some((job) => job.start && (isCurrent(job) || !/\d/.test(job.end)));
  return (isWorking ? now.getFullYear() : Math.max(...years)) - Math.min(...years);
}

const ANY_WORK = /\b(?:de|of|experiencia|experience|laboral|profesional|professional|work|minimo|minimum|at least|al menos|total|in|d|au moins|minimum|travail|professionnelle|berufserfahrung|arbeitserfahrung|erfahrung|mindestens|beruflich|trabalho|profissional|pelo menos|no minimo|esperienza|lavoro|lavorativa|professionale|almeno|di)\b/g;

/** "Mar 2019 - Present": the dates that the count comes from. */
function span(cv: Cv): string {
  const year = (date: string) => Number(date.match(/(?:19|20)\d{2}/)?.[0] ?? 0);
  const dated = cv.experience.filter(({ start }) => year(start) > 0).sort((a, b) => year(a.start) - year(b.start));
  const last = dated.find((job) => job.end && (isCurrent(job) || !/\d/.test(job.end))) ?? [...dated].sort((a, b) => year(b.end) - year(a.end))[0];
  return dated.length > 0 ? `${dated[0].start} - ${last.end}` : "";
}

/** Every tool and figure is known. In "PhD or MSc in AI" one of the two is enough, as long as the quote or the CV backs that one. */
function isCovered(what: string, quote: string, known: string): boolean {
  if (!missingWord(concreteWords(what), known)) return true;
  const options = what.split(/\s+(?:or|o|u|ou|oder)\s+/i);
  return options.length > 1 && options.some((option) => {
    const names = concreteWords(`· ${option}`);
    if (names.length > 0) return !missingWord(names, known);
    const words = option.match(/\p{L}{5,}/gu) ?? [];
    return words.length > 0 && !missingWord(words, quote);
  });
}

/** A count, or a place among the authors, is more than having published. */
const MORE_THAN_PAPERS = /\d|first.author|lead.author|primer\p{L}* autor|premier auteur|erstautor|primeir\p{L}* autor|prim\p{L}* autore|autor\p{L}* principal/u;

/** The paper that proves it: the one quoted, or one of the CV that names what the ad names. An award does not. */
function paperFor(what: string, quote: string, cv: Cv): string | null {
  if (MORE_THAN_PAPERS.test(plain(what))) return null;
  const papers = papersIn(cv);
  // The model may copy a piece of one, or several together.
  const has = (whole: string, piece: string) => piece.trim() !== "" && whole.includes(piece);
  const quoted = papers.find((paper) => has(squash(paper), squash(quote)) || has(squash(quote), squash(paper)));
  const names = concreteWords(`· ${what.replace(/^\s*\p{L}+/u, "")}`);
  if (quoted && isCovered(what, quoted, quoted)) return quoted.slice(0, 400);
  return (names.length > 0 && papers.find((paper) => paper.length <= 400 && isCovered(what, paper, paper))) || null;
}

/** "have" needs a quote that exists and that covers the tools and figures of the requirement. Otherwise it is a question. */
export function checkMatch(match: Match, cv: Cv, said: string, now = new Date()): Match {
  const known = `${strings({ ...cv, sectionOrder: [] }).join("\n")}\n${said}`;
  const requirements = match.requirements.map((item): Match["requirements"][number] => {
    const years = Number(item.what.match(YEARS)?.[1] ?? 0);
    const rest = item.what.replace(YEARS, " ");
    // Years of work in general are a sum, whatever the model thinks of them.
    if (years > 0 && years <= yearsWorked(cv, now) && !plain(rest).replace(ANY_WORK, "").match(/\p{L}/u)) return { ...item, status: "have", quote: span(cv) };
    if (asksForPapers(item.what)) {
      const paper = paperFor(item.what, item.status === "have" ? item.quote : "", cv);
      return paper ? { ...item, status: "have", quote: paper } : { ...item, status: item.status === "missing" ? "missing" : "ask", quote: "" };
    }
    if (item.status !== "have") return { ...item, quote: "" };
    const proven = isQuoted(cv, item.quote) && years <= yearsWorked(cv, now) && isCovered(rest, item.quote, known);
    // Dates show how long the person has worked, not how long with one tool.
    const isSaid = YEARS.test(item.quote);
    if (proven && years > 0 && !isSaid) return concreteWords(rest).length > 0 ? { ...item, status: "ask", quote: "" } : { ...item, quote: span(cv) };
    return proven ? item : { ...item, status: "ask", quote: "" };
  });
  const order = { have: 0, ask: 1, missing: 2 };
  return { requirements: requirements.sort((a, b) => order[a.status] - order[b.status]) };
}

const NEEDS_FACT = /\d|%|cifra|numero|cuant|fecha|resultad|figure|number|how many|date|metric|result|chiffre|combien|zahl|datum|daten von|ergebnis|wie viele|quant|quando|cifr|risultat|dato/;

/** Drops quotes that are not in the CV. A recommendation about figures or dates always needs the person. */
export function checkImprovements(card: Improvements, cv: Cv): Improvements {
  return {
    items: card.items.map((item) => ({
      ...item,
      quote: isQuoted(cv, item.quote) ? item.quote : "",
      needs: NEEDS_FACT.test(plain(item.title)) ? "fact" : item.needs,
    })),
  };
}

const ADDRESS_OR_PRICE = /https?:|www\.|\b[\w-]+\.(?:com|org|net|mx|edu|io)\b|[$€£]\s?\d|\d\s?(?:usd|mxn|d[oó]lares|pesos|dollars|euros?|reais)\b/i;

/** The model has no internet: addresses and prices go out, and so does anything it says the person has and is not in the CV. */
export function checkPaths(card: Paths, cv: Cv): Paths {
  const isClean = (text: string) => !ADDRESS_OR_PRICE.test(text);
  return {
    paths: card.paths.map((path) => ({
      ...path,
      why: isClean(path.why) ? path.why : "",
      have: path.have.filter((item) => isClean(item.what) && isQuoted(cv, item.quote)),
      missing: path.missing.filter(isClean),
      learn: path.learn.filter((item) => isClean(item.topic)),
    })),
  };
}

/** The page builds the address, so it always opens a plain search. */
export const searchUrl = (words: string) => `https://www.google.com/search?q=${encodeURIComponent(words)}`;
