import type { Lang } from "../cv/schema";

/**
 * Lower case, no accents, plain spaces, hyphens and apostrophes.
 * Keeps the length, so an index in the folded text is valid in `clean(text)`.
 */
export function fold(text: string): string {
  return Array.from(clean(text), (char) => {
    if (char.length > 1) return "  ";
    const base = char.normalize("NFD")[0].toLowerCase()[0];
    if (/[\u2010-\u2015\u2212]/.test(base)) return "-";
    if (/[\u2018\u2019\u00b4`]/.test(base)) return "'";
    if (base !== "\n" && /\s/.test(base)) return " ";
    return base;
  }).join("");
}

export function clean(text: string): string {
  return text.normalize("NFC").replace(/\r\n?/g, "\n");
}

/** Folded words separated by one space. */
export function words(text: string): string {
  return fold(text).replace(/[^a-z0-9]+/g, " ").trim();
}

/** Blanks out a span with a neutral character, keeping the length. */
export function mask(text: string, start: number, end: number): string {
  return text.slice(0, start) + ";".repeat(end - start) + text.slice(end);
}

/** "A" is left out: both languages use it. */
const common: Record<Lang, Set<string>> = {
  es: new Set("de la el los las y en con que por para del una un al se fui era mi como desde trabaje soy".split(" ")),
  en: new Set("the of and in with to for an was my at on from by i as is worked".split(" ")),
};

/** The language most of the text is in, or null when there is not enough to tell. */
export function guessLang(text: string): Lang | null {
  let score = 0;
  for (const word of words(text).split(" ")) {
    if (common.es.has(word)) score++;
    if (common.en.has(word)) score--;
  }
  return score === 0 ? null : score > 0 ? "es" : "en";
}
