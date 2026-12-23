/** Words that make a job look bigger without a figure to catch: "millions of", "Senior". */

import { plain } from "../text";

type Family = [says: RegExp, backed: RegExp];

/** The second pattern is what backs the first: the same idea in either language, or a figure of that size. */
const SIZES: Family[] = [
  [/\b(?:billions?|miles de millones)\b/, /\b(?:billions?|miles de millones)\b|\d\s?(?:b|bn)\b/],
  [/\b(?:millions|millones)\b/, /\bmill(?:ions?|on|ones)\b|\d\s?mm?\b|\d[.,]\d{3}[.,]\d{3}/],
  [/\bthousands\b|\bmiles de\b/, /\b(?:thousands?|mil|miles)\b|\d\s?k\b|\d[.,]\d{3}|\d{4,}/],
  [/\bhundreds\b|\bcientos de\b/, /\b(?:hundreds?|cien|cientos?)\b|\d{3,}/],
  [/\b(?:dozens|decenas|docenas)\b/, /\b(?:dozens?|decenas?|docenas?)\b|\d{2,}/],
  [/\b(?:large|massive|planet)[- ]scale\b|\bgran escala\b/, /\bscale\b|\bescala\b/],
  [/\bhigh[- ](?:traffic|volume|throughput)\b|\balt[oa]s? (?:trafico|volumen|demanda)\b/, /\bhigh[- ](?:traffic|volume|throughput)\b|\balt[oa]s? (?:trafico|volumen|demanda)\b/],
  [/\bmission[- ]critical\b|\bmision critica\b/, /\bmission[- ]critical\b|\bmision critica\b/],
  [/\bworld[- ]class\b|\bclase mundial\b/, /\bworld[- ]class\b|\bclase mundial\b/],
];

/** A size nobody gave: "systems that handle millions of transactions". */
export function inventedSize(text: string, known: string): string | null {
  const [words, all] = [plain(text), plain(known)];
  for (const [says, backed] of SIZES) {
    const found = words.match(says)?.[0];
    if (found && !backed.test(all)) return found;
  }
  return null;
}

const RANKS: RegExp[] = [/\b(?:senior|sr)\b/, /\b(?:junior|jr)\b/, /\bprincipal\b/, /\bstaff (?=engineer|software|data|machine|product|design|scientist|developer)|\bstaff\b(?=$)/, /\b(?:director|directora)\b/, /\b(?:vp|vice president|vicepresident[ea])\b/];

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
