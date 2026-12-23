import type { Lang } from "../cv/schema";
import { isFirstPair, langs } from "../lang";

/** Letters without a plain one inside. One for one here, so the length holds; `words` writes them in full. */
const LETTERS: Record<string, string> = { "\u00df": "s", "\u0153": "o", "\u00e6": "a" };

/**
 * Lower case, no accents, plain spaces, hyphens and apostrophes.
 * Keeps the length, so an index in the folded text is valid in `clean(text)`.
 */
export function fold(text: string): string {
  return Array.from(clean(text), (char) => {
    if (char.length > 1) return "  ";
    const base = LETTERS[char.toLowerCase()] ?? char.normalize("NFD")[0].toLowerCase()[0];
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
  const whole = text.replace(/\u00df/g, "ss").replace(/\u0153/gi, "oe").replace(/\u00e6/gi, "ae");
  return fold(whole).replace(/[^a-z0-9]+/g, " ").trim();
}

/** Blanks out a span with a neutral character, keeping the length. */
export function mask(text: string, start: number, end: number): string {
  return text.slice(0, start) + ";".repeat(end - start) + text.slice(end);
}

/** "A" is left out: too many languages use it. The words that two share count for both. */
const common: Record<Lang, Set<string>> = {
  es: new Set("de la el los las y en con que por para del una un al se fui era mi como desde trabaje soy".split(" ")),
  en: new Set("the of and in with to for an was my at on from by i as is worked".split(" ")),
  fr: new Set("de la le les des du et en dans pour avec sur par un une au aux est que qui je j ai l d mon ma chez depuis nous sont ete".split(" ")),
  de: new Set("der die das und in den dem des von mit fur im am an auf zu zur zum als bei ein eine einer ich habe bin seit nach sowie uber bis durch aus nicht".split(" ")),
  pt: new Set("de do da dos das e em no na nos nas com para por que um uma ao eu fui minha meu desde pela pelo mais sou os as nao".split(" ")),
  it: new Set("di del della dei delle il lo la gli le e in nel nella con per che un una al alla ho sono come presso dal da mio mia sul anni non".split(" ")),
};
/** Letters and endings that only one of them has. */
const typical: [Lang, RegExp][] = [
  ["de", /[\u00e4\u00f6\u00df]/i],
  ["fr", /\u0153|\u00ea|\u00e8re\b|\b[cdjlmnqs]['\u2019]\p{L}/iu],
  ["pt", /[\u00e3\u00f5]|\p{L}{3}ei\b/iu],
  ["it", /[\u00f2\u00ec]|\p{L}zion[ei]\b/iu],
];

/** Words of the later languages that Spanish or English also write: alone, they prove nothing ("No answer", "hace dos meses"). */
const shared = new Set("no do dos lo le la e un una que per come on as an am die in con son des mais me mi ma il i de al du di os mon dal com ai".split(" "));

/**
 * The language most of the text is in, or null when there is not enough to tell. Between several that fit alike,
 * the first of `among`, so callers put first the one they expect. A language other than Spanish and English needs a
 * word or a letter that those two do not have, unless it is the one expected.
 */
export function guessLang(text: string, among: readonly Lang[] = langs): Lang | null {
  const said = words(text).split(" ");
  const score = (lang: Lang) => {
    const own = said.filter((word) => common[lang].has(word));
    const signs = typical.filter(([of, sign]) => of === lang && sign.test(text)).length;
    const isSure = isFirstPair(lang) || lang === among[0] || signs > 0 || own.some((word) => ![shared, common.es, common.en].some((known) => known.has(word)));
    return isSure ? own.length + signs : 0;
  };
  const scores = among.map(score);
  const best = Math.max(...scores);
  if (best === 0) return null;
  // Between Spanish and English a draw says nothing: both are written every day by the same people.
  const [es, en] = [scores[among.indexOf("es")], scores[among.indexOf("en")]];
  return es === best && en === best ? null : among[scores.indexOf(best)];
}

/** Spanish and English win a draw, unless the CV is in one of the others. That one is also the answer when nothing tells. */
export function guessLike(text: string, expected: Lang): Lang | null {
  if (isFirstPair(expected)) return guessLang(text);
  return guessLang(text, [expected, ...langs.filter((lang) => lang !== expected)]) ?? expected;
}

/** Which of two languages, by the words that only one of them has: "in" is English, German and Italian. Null when none tells. */
export function guessBetween(text: string, one: Lang, other: Lang): Lang | null {
  if (isFirstPair(one) && isFirstPair(other)) return guessLang(text, [one, other]);
  const said = words(text).split(" ");
  const [a, b] = ([[one, other], [other, one]] as const).map(([lang, rest]) =>
    said.filter((word) => common[lang].has(word) && !common[rest].has(word)).length + typical.filter(([of, sign]) => of === lang && sign.test(text)).length);
  return a === b ? null : a > b ? one : other;
}
