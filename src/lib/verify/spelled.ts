/** Numbers written as words in French, German, Portuguese and Italian. Spanish and English are read in numbers.ts. */

import type { Lang } from "../cv/schema";

type NewLang = Exclude<Lang, "es" | "en">;
export const readsSpelled = (lang: Lang | null): lang is NewLang => lang !== null && lang !== "es" && lang !== "en";

const list = (names: string) => names.split(" ");
/** From 0 to 19, and the tens. All without accents, as `fold` leaves the text. */
const SMALL: Record<NewLang, string[]> = {
  fr: list("zero un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf"),
  de: list("null ein zwei drei vier funf sechs sieben acht neun zehn elf zwolf dreizehn vierzehn funfzehn sechzehn siebzehn achtzehn neunzehn"),
  pt: list("zero um dois tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove"),
  it: list("zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove"),
};
const TENS: Record<NewLang, string[]> = {
  fr: list("- - vingt trente quarante cinquante soixante soixante quatre-vingt quatre-vingt"),
  de: list("- - zwanzig dreissig vierzig funfzig sechzig siebzig achtzig neunzig"),
  pt: list("- - vinte trinta quarenta cinquenta sessenta setenta oitenta noventa"),
  it: list("- - venti trenta quaranta cinquanta sessanta settanta ottanta novanta"),
};
const PT_HUNDREDS = list("- cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos");

const spellTens: Record<NewLang, (n: number) => string> = {
  fr: (n) => {
    const ten = Math.floor(n / 10);
    // 70 to 79 and 90 to 99 count on from sixty and from eighty.
    const rest = ten === 7 || ten === 9 ? (n % 10) + 10 : n % 10;
    if (rest === 0) return n === 80 ? "quatre-vingts" : TENS.fr[ten];
    return `${TENS.fr[ten]}${(rest === 1 || rest === 11) && ten < 8 ? "-et-" : "-"}${SMALL.fr[rest]}`;
  },
  de: (n) => (n % 10 === 0 ? TENS.de[n / 10] : `${SMALL.de[n % 10]}und${TENS.de[Math.floor(n / 10)]}`),
  pt: (n) => (n % 10 === 0 ? TENS.pt[n / 10] : `${TENS.pt[Math.floor(n / 10)]}-e-${SMALL.pt[n % 10]}`),
  it: (n) => {
    const [ten, unit] = [TENS.it[Math.floor(n / 10)], n % 10];
    if (unit === 0) return ten;
    return `${unit === 1 || unit === 8 ? ten.slice(0, -1) : ten}${SMALL.it[unit]}`;
  },
};

function spell(n: number, lang: NewLang): string {
  if (n < 20) return SMALL[lang][n];
  if (n < 100) return spellTens[lang](n);
  const [hundred, rest] = [Math.floor(n / 100), n % 100];
  const tail = rest ? spell(rest, lang) : "";
  if (lang === "pt") return n === 100 ? "cem" : `${PT_HUNDREDS[hundred]}${tail && `-e-${tail}`}`;
  if (lang === "fr") return `${hundred > 1 ? `${SMALL.fr[hundred]}-` : ""}cent${hundred > 1 && !tail ? "s" : ""}${tail && `-${tail}`}`;
  if (lang === "de") return `${SMALL.de[hundred]}hundert${tail}`;
  return `${hundred > 1 ? SMALL.it[hundred] : ""}cento${tail}`;
}

/** Other ways to write the same number. */
const ALSO: Record<NewLang, [string, number][]> = {
  fr: [["une", 1], ["douzaine", 12]],
  de: [["eins", 1], ["eine", 1], ["einen", 1], ["einem", 1], ["einer", 1], ["eines", 1], ["hundert", 100], ["dutzend", 12]],
  pt: [["uma", 1], ["duas", 2], ["catorze", 14], ["duzentas", 200], ["trezentas", 300], ["quatrocentas", 400], ["quinhentas", 500], ["duzia", 12]],
  it: [["un", 1], ["una", 1], ["dozzina", 12], ["ventitre", 23]],
};
const THOUSAND: Record<NewLang, string[]> = { fr: ["mille"], de: ["tausend"], pt: ["mil"], it: ["mila", "mille"] };
const MILLION: Record<NewLang, RegExp> = { fr: /^millions?$/, de: /^millionen?$/, pt: /^milh(?:ao|oes)$/, it: /^milion[ei]$/ };

const tables: Partial<Record<NewLang, Map<string, number>>> = {};
/** Every name up to 999, with its words joined: "vingt et un", "vingt-et-un" and "vingtetun" are all "vingtetun". */
function table(lang: NewLang): Map<string, number> {
  return (tables[lang] ??= new Map([...Array.from({ length: 999 }, (_, i) => [spell(i + 1, lang).replaceAll("-", ""), i + 1] as [string, number]), ...ALSO[lang]]));
}

export type Spelled = { end: number; value: number; scale: number; isArticle: boolean };

/** The longest number that starts at `start`: "trois cents", "dreihundertfunfzig", "duemila", "dois milhoes". */
export function readSpelled(text: string, start: number, lang: NewLang): Spelled | null {
  const words: { text: string; end: number }[] = [];
  const next = /[ -]?([a-z]+)(?![a-z0-9])/y;
  next.lastIndex = start;
  for (let m = next.exec(text); m && words.length < 9; m = next.exec(text)) words.push({ text: m[1], end: m.index + m[0].length });

  /** The longest run of words from `from` that is a number under a thousand. */
  const under1000 = (from: number): { value: number; count: number } | null => {
    for (let to = words.length; to > from; to--) {
      const value = table(lang).get(words.slice(from, to).map((word) => word.text).join(""));
      if (value !== undefined) return { value, count: to - from };
    }
    return null;
  };

  // "zweitausend" and "duemila" hide their thousands inside one word.
  const glued = words[0] && THOUSAND[lang].find((name) => words[0].text.length > name.length && words[0].text.endsWith(name));
  const gluedHead = glued ? table(lang).get(words[0].text.slice(0, -glued.length)) : undefined;
  if (gluedHead) return { end: words[0].end, value: gluedHead * 1e3, scale: 1e3, isArticle: false };

  const head = under1000(0);
  const at = head?.count ?? 0;
  const isThousand = words[at] !== undefined && THOUSAND[lang].includes(words[at].text);
  if (!head && !isThousand) return null;
  if (isThousand) {
    const skip = lang === "pt" && words[at + 1]?.text === "e" ? 2 : 1;
    const rest = under1000(at + skip);
    const last = rest ? at + skip + rest.count - 1 : at;
    return { end: words[last].end, value: (head?.value ?? 1) * 1e3 + (rest?.value ?? 0), scale: 1e3, isArticle: false };
  }
  if (words[at] && MILLION[lang].test(words[at].text)) return { end: words[at].end, value: head!.value * 1e6, scale: 1e6, isArticle: false };
  return { end: words[at - 1].end, value: head!.value, scale: 1, isArticle: head!.value === 1 };
}
