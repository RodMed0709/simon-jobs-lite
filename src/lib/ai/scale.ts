/** Words that make a job look bigger without a figure to catch: "millions of", "Senior". */

import { plain } from "../text";

type Family = [says: RegExp, backed: RegExp];

/** The second pattern is what backs the first: the same idea in any language, or a figure of that size. */
const SIZES: Family[] = [
  [/\b(?:billions?|miles de millones|milliards?|milliarden|bilhoes|miliardi)\b/, /\b(?:billions?|miles de millones|milliarden?|bilh(?:oes|ao)|miliard[oi]|mrd|milliards?|milliarden|bilhoes|miliardi)\b|\d\s?(?:b|bn)\b/],
  [/\b(?:millions|millones|millionen|milhoes|milioni)\b/, /\b(?:mill(?:ions?|on|ones|ionen)|milh(?:oes|ao)|milion[ei]|mio)\b|\d\s?mm?\b|\d[.,]\d{3}[.,]\d{3}/],
  [/\bthousands\b|\bmiles de\b|\b(?:milliers|tausende[nr]?|milhares|migliaia)\b/, /\b(?:thousands?|mil|miles|mille|milliers|tausend\w*|milhares|migliaia|mila)\b|\d \d{3}|\d\s?k\b|\d[.,]\d{3}|\d{4,}/],
  [/\bhundreds\b|\bcientos de\b|\b(?:centaines|hunderte[nr]?|centenas|centinaia)\b/, /\b(?:hundreds?|cien|cientos?|cents?|centaines?|\w*hundert\w*|cem|centenas?|cento|centinaia)\b|\d{3,}/],
  [/\b(?:dozens|decenas|docenas|dizaines|douzaines|dutzende[nr]?|dezenas|duzias|decine|dozzine)\b/, /\b(?:dozens?|decenas?|docenas?|dizaines?|douzaines?|dutzend\w*|dezenas?|duzias?|decin[ae]|dozzin[ae])\b|\d{2,}/],
  [/\b(?:large|massive|planet)[- ]scale\b|\bgran escala\b|\bgrande echelle\b|\bgrossem (?:massstab|stil)\b|\b(?:grande|larga) escala\b|\blarga scala\b/, /\bscale\b|\bescala\b|\bechelle\b|\bmassstab\b|\bscala\b/],
  [/\bhigh[- ](?:traffic|volume|throughput)\b|\balt[oa]s? (?:trafico|volumen|demanda)\b/, /\bhigh[- ](?:traffic|volume|throughput)\b|\balt[oa]s? (?:trafico|volumen|demanda)\b/],
  [/\bmission[- ]critical\b|\bmision critica\b/, /\bmission[- ]critical\b|\bmision critica\b/],
  [/\bworld[- ]class\b|\bclase mundial\b/, /\bworld[- ]class\b|\bclase mundial\b/],
];

/** A size nobody gave: "systems that handle millions of transactions". */
export function inventedSize(text: string, known: string): string | null {
  const [words, all] = [text, known].map((one) => plain(one).replaceAll("\u00df", "ss"));
  for (const [says, backed] of SIZES) {
    const found = words.match(says)?.[0];
    if (found && !backed.test(all)) return found;
  }
  return null;
}

const RANKS: RegExp[] = [/\b(?:senior|sr)\b/, /\b(?:junior|jr)\b/, /\bprincipal\b/, /\bstaff (?=engineer|software|data|machine|product|design|scientist|developer)|\bstaff\b(?=$)/, /\b(?:director|directora|directeur|directrice|direktor(?:in)?|diretora?|direttore|direttrice)\b/, /\b(?:vp|vice president|vicepresident[ea]|vice-president[ea]?|vizeprasident(?:in)?)\b/];

/** A rank in a title that its source does not have: "Senior" for "Staff". */
export function inventedRank(title: string, source: string): string | null {
  for (const rank of RANKS) {
    const found = plain(title).match(rank)?.[0];
    if (found && !rank.test(plain(source))) return found.trim();
  }
  return null;
}

/** "experience of TypeScript experience": a long word said twice in a few words. */
export function stutter(text: string): string | null {
  for (const sentence of plain(text).split(/[.;:]\s/)) {
    const words = sentence.match(/\p{L}+/gu) ?? [];
    const found = words.find((word, i) => word.length >= 8 && words.slice(i + 1, i + 9).includes(word));
    if (found) return found;
  }
  return null;
}
