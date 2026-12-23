/**
 * A proposal that a button asked for is written by the model on its own initiative, so what goes too far is taken out
 * here and the rest is kept. Asking the model again costs more, and it often makes the same mistake.
 */

import { proposalSchema, type Operation, type Proposal } from "../cv/proposal";
import type { Lang } from "../cv/schema";
import { plain, sentences } from "../text";
import type { ChatInput } from "./chat-request";
import { bulletFromElsewhere, bulletFromNowhere, claimGap, currentAsk, isAfterMatch, namesOutside, outsideGap, OWN_REASON, skillFromElsewhere } from "./advice";
import { bulletsBefore, keepNames, keepSummaryNames } from "./names";
import { proposalGap } from "./proposal-rules";
import { onlyLine } from "./shine";
import { lostBullet } from "./wording";

const YEARS = /(?:(?:m[aá]s de|over|more than|about|unos|casi|almost|nearly|plus de|environ|pr[eè]s de|[uü]ber|mehr als|rund|mais de|cerca de|pi[uù] di|oltre|circa)\s+)?\d+\+?\s*(?:a[nñ]os|years?|ans|ann[eé]es|jahren?|anni)(?:\s+(?:de |of |d['’]|di )?(?:experi[eê]ncia|exp[eé]rience|\p{L}*erfahrung|esperienza))?/giu;
const EXPERIENCE: Record<Lang, string> = { es: "experiencia", en: "experience", fr: "expérience", de: "Erfahrung", pt: "experiência", it: "esperienza" };

function withoutMadeUp(before: string[], after: string[], said: string): string[] {
  const made = bulletFromNowhere(before, after, said);
  return made === null ? after : withoutMadeUp(before, after.filter((bullet) => bullet !== made), said);
}

export function repairAsked(input: string, { cv, messages, lang }: ChatInput, said: string): string | null {
  if (!isAfterMatch(messages) && !currentAsk(messages)) return null;
  let parsed;
  try {
    parsed = proposalSchema.safeParse(JSON.parse(input));
  } catch {
    return null;
  }
  if (!parsed.success) return null;

  const ask = currentAsk(messages);
  if (ask?.kind === "shine") {
    const only = onlyLine(parsed.data.operations, cv, ask);
    const proposal = only && { reason: parsed.data.reason, operations: [only] };
    return proposal && !proposalGap(proposal, cv, said) && !outsideGap(proposal, cv, said, messages) ? JSON.stringify(proposal) : null;
  }

  const gap = (operation: Operation, reason = "x") => {
    const proposal: Proposal = { reason, operations: [operation] };
    return proposalGap(proposal, cv, said) ?? outsideGap(proposal, cv, said, messages);
  };
  const claims = (operation: Operation) => proposalGap({ reason: "x", operations: [operation] }, cv, said) ?? claimGap({ reason: "x", operations: [operation] }, cv, said, messages);
  const mend = (operation: Operation): Operation => {
    if (operation.op === "setSummary") {
      const value = claims(operation) ? operation.value.replace(YEARS, EXPERIENCE[cv.lang]) : operation.value;
      const honest = sentences(value).filter((sentence) => !claims({ ...operation, value: sentence })).join(" ");
      return { ...operation, value: honest && keepSummaryNames(cv.summary, honest) };
    }
    if (operation.op === "updateSkillGroup" && operation.patch.items) {
      const items = operation.patch.items.filter((item) => !skillFromElsewhere(cv, operation.id, [item]) && !gap({ op: "addSkillGroup", item: { label: "", items: [item] } }));
      const before = cv.skills.find(({ id }) => id === operation.id)?.items ?? [];
      const kept = new Set(items.map(plain));
      return { ...operation, patch: { ...operation.patch, items: [...items, ...before.filter((item) => !kept.has(plain(item)))] } };
    }
    if (operation.op === "updateExperience" || operation.op === "updateEntry") {
      if (!operation.patch.bullets) return operation;
      const before = bulletsBefore(operation, cv);
      const bullets = keepNames(before, withoutMadeUp(before, operation.patch.bullets.filter((bullet) => !bulletFromElsewhere(cv, operation.id, [bullet])), said));
      // What it left out goes back at the end.
      for (let lost = lostBullet(before, bullets, ""); lost; lost = lostBullet(before, bullets, "")) bullets.push(lost);
      return { ...operation, patch: { bullets } } as Operation;
    }
    return operation;
  };
  let operations = parsed.data.operations.map(mend).filter((operation) => !(operation.op === "setSummary" && !operation.value) && !gap(operation));
  if (operations.length === 0) return null;
  // A summary that lost its first sentence reads broken. With other changes to offer, the person keeps their own.
  const isCut = (operation: Operation) => operation.op === "setSummary" && !parsed.data.operations.some((other) => other.op === "setSummary" && other.value.trim().startsWith(operation.value.slice(0, 12)));
  if (operations.length > 1) operations = operations.filter((operation) => !isCut(operation));
  // The reason was written for the whole proposal: it must not name what was taken out.
  const isWhole = JSON.stringify(operations) === JSON.stringify(parsed.data.operations);
  return JSON.stringify({ reason: isWhole && !namesOutside(parsed.data.reason, cv, said, messages) ? parsed.data.reason : OWN_REASON[lang], operations });
}
