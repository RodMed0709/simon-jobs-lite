/** Dates follow a fixed list of words, so no model touches them. */

import type { Lang } from "../cv/schema";
import { langs } from "../lang";
import { months } from "../months";
import { plain } from "../text";

/** An end that has not come yet: how each language says it, and how it is written when it comes from another. */
const NOW: Record<Lang, [says: RegExp, word: string]> = {
  es: [/^(actual|actualidad|actualmente|presente|al presente|a la fecha|hoy)$/, "Actual"],
  en: [/^(present|current|now|today|to date|ongoing)$/, "Present"],
  fr: [/^(?:a |jusqu'a )?(?:ce jour|aujourd'hui|present|maintenant)$|^actuel(?:lement)?$|^en cours$/, "aujourd'hui"],
  de: [/^(?:bis )?(?:heute|jetzt)$|^aktuell$|^derzeit$|^laufend$|^gegenwart$/, "heute"],
  pt: [/^(?:ate )?(?:o momento|hoje|o presente|agora)$|^(?:atual|atualmente|presente|em andamento)$/, "atual"],
  it: [/^(?:ad |fino a(?:d)? )?oggi$|^(?:attuale|attualmente|presente|in corso|al presente)$/, "oggi"],
};

/** "since 2020", for a start without an end. */
const SINCE: Record<Lang, string> = { es: "desde", en: "since", fr: "depuis", de: "seit", pt: "desde", it: "dal" };
const STARTS_WITH_SINCE = /^(?:desde|since|depuis|seit|dal)\s+/i;

type Unit = "year" | "month";
const UNITS: Record<Lang, Record<Unit, [one: string, many: string]>> = {
  es: { year: ["año", "años"], month: ["mes", "meses"] },
  en: { year: ["year", "years"], month: ["month", "months"] },
  fr: { year: ["an", "ans"], month: ["mois", "mois"] },
  de: { year: ["Jahr", "Jahre"], month: ["Monat", "Monate"] },
  pt: { year: ["ano", "anos"], month: ["mês", "meses"] },
  it: { year: ["anno", "anni"], month: ["mese", "mesi"] },
};
const ALMOST: Record<Lang, string> = { es: "casi", en: "almost", fr: "presque", de: "fast", pt: "quase", it: "quasi" };
const MORE_THAN: Record<Lang, string> = { es: "más de", en: "more than", fr: "plus de", de: "mehr als", pt: "mais de", it: "più di" };

/** "2+ years", "más de 2 años": an end that counts instead of naming a date. */
const COUNTED =
  /^(mas de |over |more than |plus de |mehr als |uber |mais de |piu di |oltre |casi |almost |nearly |presque |fast |quase |quasi )?(\d+(?:[.,]\d+)?)\s*(\+?)\s*(anos?|years?|yrs?|ans?|annees?|jahre?|anni|anno|mes(?:es)?|months?|mois|monate?|mesi|mese)$/;

function translateCount(date: string, to: Lang): string | null {
  const [, before, figure, plus, unit] = plain(date.trim()).match(COUNTED) ?? [];
  if (!figure) return null;
  const [one, many] = UNITS[to][/^[ayj]/.test(unit) ? "year" : "month"];
  const start = !before ? "" : /^(?:casi|almost|nearly|presque|fast|quas[ei])/.test(before) ? `${ALMOST[to]} ` : `${MORE_THAN[to]} `;
  return `${start}${figure}${plus} ${Number(figure.replace(",", ".")) !== 1 || plus ? many : one}`;
}

const bare = (name: string) => plain(name).replace(".", "");
const indexOf = (kind: "long" | "short") => new Map(langs.flatMap((lang) => months[lang][kind].map((name, i) => [bare(name), i] as const)));
/** "May", "mai" and "juin" are whole names too, so the long ones are looked up first. */
const LONG = indexOf("long");
const SHORT = indexOf("short").set("sept", 8);

/** English and German write months with a capital; the rest keep the one the date had, or none. */
function monthIn(to: Lang, name: string): string | null {
  const word = bare(name);
  const kind = LONG.has(word) ? "long" : "short";
  const index = LONG.get(word) ?? SHORT.get(word);
  if (index === undefined) return null;
  // Already in this language: as the person wrote it.
  if (to !== "en" && to !== "de" && [...months[to].long, ...months[to].short].some((own) => bare(own) === word)) return name;
  const own = months[to][kind][index];
  const hasCapital = to === "es" && name[0] === name[0].toUpperCase();
  return hasCapital ? own[0].toUpperCase() + own.slice(1) : own;
}

export function translateDate(date: string, to: Lang): string {
  const word = plain(date.trim()).replaceAll("’", "'").replace(/\.$/, "");
  // "présent" is French, and "Present" is not.
  const isEnglish = /^present$/i.test(date.trim());
  if ((!NOW[to][0].test(word) || (isEnglish && to === "fr")) && langs.some((lang) => NOW[lang][0].test(word))) return NOW[to][1];
  const counted = translateCount(date, to);
  if (counted) return counted;
  const words = date.replace(/(\p{L}+)(\.?)/gu, (whole, name: string, dot: string) => {
    const month = monthIn(to, name);
    if (month === null) return whole;
    return month.endsWith(".") ? month : month + dot;
  });
  const since = words.replace(STARTS_WITH_SINCE, () => `${SINCE[to]} `);
  return to === "es" || to === "pt" ? since : since.replace(/(\p{L}) del? (?=\d{4})/gu, "$1 ");
}
