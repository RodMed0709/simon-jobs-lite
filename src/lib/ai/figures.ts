/** The same figure in another language: "12 500", "12.500" and "12,500", or "1,5" and "1.5". */

import type { Lang } from "../cv/schema";
import { isFirstPair } from "../lang";

const pick = (text: string) => [...text.matchAll(/\d+(?:[.,:/]\d+)*/g)].map(([match]) => match);
/** The space that French puts between thousands, whichever of them it is. */
const joined = (text: string) => text.replace(/(?<![\d.,])(\d{1,3})((?:[ \u00a0\u202f]\d{3})+)(?!\d)/g, (_, head: string, rest: string) => `${head}${rest.replace(/\D/g, "")}`);

const COMMA_DECIMALS = new Set<Lang>(["fr", "de", "pt", "it"]);

/** One spelling for each value: no thousands separators, and a point for decimals. */
function canonical(figure: string, lang: Lang): string {
  if (/[:/]/.test(figure)) return figure;
  const [group, decimal] = COMMA_DECIMALS.has(lang) ? [".", ","] : [",", "."];
  const isGrouped = new RegExp(`^[1-9]\\d{0,2}(?:\\${group}\\d{3})+(?:\\${decimal}\\d+)?$`).test(figure);
  if (isGrouped) return figure.replaceAll(group, "").replace(decimal, ".");
  return new RegExp(`^\\d+\\${decimal}\\d+$`).test(figure) ? figure.replace(decimal, ".") : figure;
}

/**
 * Every figure of `source` is in `translated`, and no other. Spanish of Mexico and English write figures alike, so
 * between them each one must be the same letter by letter. Elsewhere a copied "1.200" may be wrong: in English it is 1.2.
 */
export function sameFigures(source: string, translated: string, from: Lang | null, to: Lang | null): boolean {
  const figures = (text: string, lang: Lang | null) =>
    from === null || to === null || (isFirstPair(from) && isFirstPair(to)) ? pick(text) : pick(joined(text)).map((figure) => canonical(figure, lang!));
  const [old, now] = [figures(source, from).sort(), figures(translated, to).sort()];
  return old.length === now.length && old.every((figure, i) => figure === now[i]);
}
