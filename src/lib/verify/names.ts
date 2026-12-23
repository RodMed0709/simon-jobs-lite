import type { Lang } from "../cv/schema";
import { isOccupation, terms, type Term } from "./lexicon";
import { isFirstPair } from "../lang";
import { clean, guessLike, words } from "./text";

/** Keeps "asistente, gerente" from reading as "asistente de gerente". */
const comma: Term = { concepts: [","], known: true };

/** One source text (the file, or one message), ready to look names up in. */
export type NameIndex = { lang: Lang | null; lines: Term[][]; all: Term[]; plain: string[]; acronyms: Set<string> };

/** `cvLang` settles which language a short text is in, when it could be several. */
export function indexNames(source: string, cvLang: Lang): NameIndex {
  const lang = guessLike(source, cvLang);
  const lines = clean(source)
    .split(/\n|[;|\u2022]|[.!?](?=\s+\p{Lu}{1}\p{Ll})/u)
    .map((line) => line.split(/,(?!\d)/).map(words).filter(Boolean))
    .filter((line) => line.length > 0);
  const byLine = lines.map((line) => line.map((chunk) => terms(chunk, lang)).reduce((all, chunk) => (all.length > 0 ? [...all, comma, ...chunk] : chunk), []));
  return {
    lang,
    lines: byLine,
    all: byLine.flat().filter((term) => term !== comma),
    plain: lines.flat().join(" ").split(" "),
    acronyms: findAcronyms(source),
  };
}

/** Initials of runs of capitalised words: "Centro Médico Lirio" gives "cml". */
function findAcronyms(source: string): Set<string> {
  const out = new Set<string>();
  const run = /\p{Lu}[\p{L}]+(?:[ ]+(?:(?:de|del|la|las|los|y|of|the|and|for|en|in|du|des|et|fur|für|und|der|da|do|dos|e|di|della)[ ]+)*\p{Lu}[\p{L}]+){2,7}/gu;
  for (const [match] of clean(source).matchAll(run)) {
    const initials = match.split(/ +/).filter((word) => /^\p{Lu}/u.test(word)).map((word) => words(word)[0]).join("");
    for (let i = 0; i < initials.length; i++) {
      for (let j = i + 3; j <= initials.length; j++) out.add(initials.slice(i, j));
    }
  }
  return out;
}

const legalSuffix = /(?: (?:s ?a ?p ?i|s ?a ?b|s ?a|s ?c|s de r ?l|s ?r ?l|inc|incorporated|llc|ltd|limited|corp|corporation|co|gmbh|s ?l))?(?: de c ?v)?$/;

export function hasOrganization(index: NameIndex, value: string): boolean {
  const matches = (name: string) => {
    const plain = words(name);
    const core = plain.replace(legalSuffix, "") || plain;
    if (!core) return true;
    if (/^[\p{Lu}.&\s-]{3,12}$/u.test(name.trim()) && index.acronyms.has(core.replace(/ /g, ""))) return true;
    return hasJoined(index.plain, core.replace(/ /g, "")) || hasTerms(index, terms(core), null);
  };
  return wholeOrParts(value, matches);
}

export function hasTitle(index: NameIndex, value: string, lang: Lang): boolean {
  return wholeOrParts(value, (title) => hasTerms(index, titleTerms(title, lang), lang));
}

/** A headline is written freely, so only the occupation it claims is checked. */
export function hasHeadline(index: NameIndex, value: string, lang: Lang): boolean {
  return value.split(/[|,/\u00b7\u2022]| - /).every((part) => {
    const claimed = titleTerms(part, lang).filter(isOccupation);
    return claimed.length === 0 || hasTerms(index, claimed, lang);
  });
}

function titleTerms(title: string, lang: Lang): Term[] {
  const all = terms(words(title), lang);
  // "Bachelor's in Systems Engineering" is how "Ingeniería en Sistemas" translates.
  const isEngineering = all.some((term) => term.concepts.includes("ingenieria"));
  // "Software Engineer Intern" is "Practicante de ingeniería de software".
  const isIntern = all.some((term) => term.concepts.includes("becario"));
  return all
    .filter((term) => !(isEngineering && term.concepts.includes("qbachelor")))
    .map((term) => (isIntern && term.concepts.includes("ingenieria") ? { ...term, concepts: [...term.concepts, "ingeniero"] } : term));
}

function wholeOrParts(value: string, matches: (part: string) => boolean): boolean {
  if (matches(value)) return true;
  const parts = value.split(/[/(),|\u00b7\u2022]|\s[-\u2013\u2014]\s/).filter((part) => words(part));
  return parts.length > 1 && parts.every(matches);
}

/** "H-E-B" and "HEB" are the same name. */
function hasJoined(plain: string[], target: string): boolean {
  if (target.length < 3) return false;
  return plain.some((_, start) => {
    let joined = "";
    for (let i = start; i < plain.length && joined.length < target.length; i++) joined += plain[i];
    return joined === target;
  });
}

const lowersBefore = ["becario", "junior", "asistente", "auxiliar", "ayudante"];
const lowersAfter = ["becario", "junior"];

/** The source says "Software Engineer Intern" and the CV only "Software Engineer". */
function dropsRank(line: Term[], first: number, last: number, claim: Term[], alike: typeof same): boolean {
  const lowers = (term: Term | undefined, ranks: string[]) =>
    term !== undefined && term.concepts.some((concept) => ranks.includes(concept)) && !claim.some((other) => alike(other, term));
  return lowers(line[first - 1], lowersBefore) || lowers(line[last + 1], lowersAfter);
}

const same = (a: Term, b: Term) => a.concepts.some((concept) => b.concepts.includes(concept));
/**
 * Inside one of the later languages: "responsable" and "chef" may both be "manager" in English, but they are not the
 * same job in French. The word itself is the last concept, so "vendeur" and "vendeuse" are compared without it.
 */
const sameWord = (a: Term, b: Term) => {
  const [mine, theirs] = [a, b].map(({ concepts, known }) => (known && concepts.length > 1 ? concepts.slice(0, -1) : concepts));
  return a.concepts.at(-1) === b.concepts.at(-1) || (mine.length === theirs.length && mine.every((concept) => theirs.includes(concept)));
};

/**
 * All the words close together on one line, in any order (translation reorders
 * them), or one after another across a line break. With `lang`, a word missing
 * from the lexicon is let through when the source is in the other language and
 * the rest of the title is there: we cannot tell a translation from an invention.
 */
function hasTerms(index: NameIndex, claim: Term[], lang: Lang | null): boolean {
  if (claim.length === 0) return true;
  const translated = lang !== null && index.lang !== null && index.lang !== lang;
  const alike = lang !== null && !isFirstPair(lang) && index.lang === lang ? sameWord : same;
  const size = claim.length + 3;
  let lowered = false;
  for (const line of index.lines) {
    for (let start = 0; start < line.length; start++) {
      if (!claim.some((term) => alike(term, line[start]))) continue;
      const window = line.slice(start, start + size);
      const missing = claim.filter((term) => !window.some((other) => alike(term, other)));
      const matched = window.flatMap((term, i) => (claim.some((other) => alike(term, other)) ? [start + i] : []));
      if (lang !== null && dropsRank(line, matched[0], matched[matched.length - 1], claim, alike)) {
        lowered = true;
        continue;
      }
      if (missing.length === 0) return true;
      if (translated && missing.length < claim.length && missing.every((term) => !term.known)) return true;
    }
  }
  if (lowered) return false;
  return index.all.some((_, start) => claim.every((term, i) => index.all[start + i] && alike(term, index.all[start + i])));
}
