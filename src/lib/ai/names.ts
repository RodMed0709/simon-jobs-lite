/** What a rewrite asked for by a button may not lose: organizations, products, places, awards, degrees and figures. */

import { missingName, missingWord } from "../advice/words";
import type { Operation } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { plain, sentences } from "../text";
import { heirs } from "./wording";

const HONORS = /(?<!\p{L})(?:awards?|prizes?|medals?|winners?|scholarships?|premios?|medallas?|ganador\p{L}*|becas?|bachelor|master'?s|doctorate|degree|maestria|licenciatura|doctorado|prix|bourses?|doctorat|auszeichnung(?:en)?|stipendi\p{L}*|preistrager\p{L}*|\p{L}*preis|doktor\p{L}*|premio|premi(?!\p{L})|bolsa|medalhas?|mestrado|doutorado|bacharel\p{L}*|medaglia|laurea|dottorato|borsa di studio)(?!\p{L})/gu;

/** The first name, honor or figure of `before` that `after` does not have. */
export function lostName(before: string, after: string): string | null {
  return missingName(before, after) ?? missingWord(plain(before).match(HONORS) ?? [], after);
}

/** Each bullet that lost a name is put back as it was. The others stay rewritten, in their new order. */
export function keepNames(before: string[], after: string[]): string[] {
  const to = heirs(before, after);
  return after.flatMap((bullet, index) => {
    const parents = before.filter((_, i) => to[i] === index);
    return parents.some((original) => lostName(original, bullet)) ? parents : [bullet];
  });
}

/** Adds the sentences whose names were lost. When the opening one lost them, the old summary stays: two openings read badly. */
export function keepSummaryNames(before: string, after: string): string {
  const [opening, ...rest] = sentences(before);
  const lost = rest.filter((sentence) => lostName(sentence, after));
  const whole = [after, ...lost].join(" ");
  return (opening && lostName(opening, whole)) || whole.length > 1500 ? before : whole;
}

const entryOf = (cv: Cv, id: string) => cv.custom.flatMap(({ entries }) => entries).find((entry) => entry.id === id);

/** The bullets an operation replaces. */
export const bulletsBefore = (operation: Operation, cv: Cv): string[] =>
  (operation.op === "updateExperience" ? cv.experience.find(({ id }) => id === operation.id) : operation.op === "updateEntry" ? entryOf(cv, operation.id) : undefined)?.bullets ?? [];

/** Why a rewrite is refused, told to the model. */
export function nameGap(operation: Operation, cv: Cv): string | null {
  const texts: [string, string][] = operation.op === "setSummary" ? [[cv.summary, operation.value]] : [];
  if ("patch" in operation && "bullets" in operation.patch && operation.patch.bullets) {
    const [before, after] = [bulletsBefore(operation, cv), operation.patch.bullets];
    heirs(before, after).forEach((to, i) => to !== null && texts.push([before[i], after[to]]));
  }
  for (const [before, after] of texts) {
    const lost = lostName(before, after);
    if (lost) return `"${lost}" is gone from "${before.slice(0, 120)}". Keep every name, place, award, degree and figure: copy that text as it is and change only the order.`;
  }
  return null;
}
