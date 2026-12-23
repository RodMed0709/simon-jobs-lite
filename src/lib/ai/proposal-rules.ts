/** What a proposal may not contain. Plain code decides, so the model cannot talk its way around it. */

import type { Operation, Proposal } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { plain, strings } from "../text";
import { copiedDuty, jobLeftOpen, overwritesJob } from "./promotion";
import { inventedLevel } from "./language-level";
import { inventedRank, inventedSize, stutter } from "./scale";
import { structureGap } from "./structure-rules";
import { renamedPeople } from "./people";
import { inflatedBullet, lostBullet, inflatedVerb, inventedTask, lostHelp, lostSense, takesCredit } from "./wording";

const PLACEHOLDER = /\[[^\]]*\]|_{2,}|\bX{1,3}\s?%/;

const COUNTS = [
  "", "un|uno|one|ein|une?|uma?", "dos|two|deux|zwei|dois|due", "tres|three|trois|drei|três|tre", "cuatro|four|quatre|vier|quatro|quattro",
  "cinco|five|cinq|fünf|cinque", "seis|six|sechs|sei", "siete|seven|sept|sieben|sete|sette", "ocho|eight|huit|acht|oito|otto",
  "nueve|nine|neuf|neun|nove", "diez|ten|dix|zehn|dez|dieci",
];
const YEAR_WORDS = "años|years|ans|années|jahren?|anos|anni";
const YEARS = new RegExp(`(?<![\\p{L}\\d])(\\d+|${COUNTS.slice(2).join("|")})\\s*\\+?\\s*(?:${YEAR_WORDS})(?!\\p{L})`, "iu");

/** "4 years" was said as such. A 4 somewhere else in the CV proves nothing. */
function saysYears(count: string, known: string): boolean {
  const value = /\d/.test(count) ? Number(count) : COUNTS.findIndex((words) => words.split("|").includes(count.toLowerCase()));
  const forms = [String(value), COUNTS[value]].filter(Boolean).join("|");
  return new RegExp(`(?<![\\p{L}\\d])(?:${forms})\\s*\\+?\\s*(?:${YEAR_WORDS}|yrs)`, "iu").test(known);
}

const RELATIVE_DATE = /\b(año|años|mes|meses|semanas?|ayer|hoy|ahora|years?|months?|weeks?|yesterday|today|now|mois|aujourd'hui|maintenant|semaine|ans|jahre?n?|monate?n?|wochen?|gestern|heute|jetzt|ontem|hoje|agora|anos?|m[eê]s|ieri|oggi|adesso|ann[oi]|mes[ei]|settiman[ae])\b/i;

/** The end of a tool call that the model wrote inside the text. */
export const LEAKED_MARKUP = /"\s*[}\]]|<\/?[a-z_:]+[^>]*>/i;

const ANY_LANGUAGE = /habl|idioma|lengua|speak|spoke|language|fluen|biling|espanol|spanish|ingles|english|franc|french|aleman|german|portug|italian|chin|japon|japan|nahuatl|maya|sprech|sprich|sprache|langue|lingua|parl(?:e|o|a|ons|iamo)(?!\p{L})|falo|falamos|anglais|espagnol|allemand|englisch|spanisch|deutsch|inglese|spagnolo|tedesc|alemao|niederland|arab|turk|russ|polni/u;

/** Who gave a certificate, or a language, that comes from nowhere. A language may be named in another one, so any mention will do. */
export function inventedName(operation: Operation, known: string, said: string): string | null {
  const item = "item" in operation ? operation.item : "patch" in operation ? operation.patch : null;
  if (item && "issuer" in item && item.issuer) {
    const have = new Set((plain(known).match(/[\p{L}\p{N}]{3,}/gu) ?? []).map((word) => word.slice(0, 5)));
    const words = plain(item.issuer).match(/[\p{L}\p{N}]{3,}/gu) ?? [];
    if (words.length > 0 && !words.some((word) => have.has(word.slice(0, 5)))) return item.issuer;
  }
  return operation.op === "addLanguage" && !ANY_LANGUAGE.test(plain(said)) ? operation.item.name : null;
}

/** The person asked for better wording, not for another content. */
const POLISH = /mejor|pul[ei]|redacci|ortograf|reescrib|polish|wording|rewrite|reword|improve|clearer|am[eé]lior|formul|verbesser|umschreib|besser|melhor|reescrev|miglior|riscriv/i;
const lastWords = (said: string) => said.trim().split("\n").at(-1) ?? "";

/** The first three letters of the month in a date, or nothing. */
export const month = (date: string) => date.toLowerCase().match(/\p{L}{3}/u)?.[0] ?? "";

const LISTS = {
  updateExperience: "experience",
  updateEducation: "education",
  updateCertification: "certifications",
  updateSkillGroup: "skills",
  updateLanguage: "languages",
} as const;

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** True when the operation would leave the CV as it is. Unknown ids count, since they match nothing. */
export function changesNothing(operation: Operation, cv: Cv): boolean {
  switch (operation.op) {
    case "setPerson":
      return Object.entries(operation.patch).every(([key, value]) => equal(cv.person[key as keyof Cv["person"]], value));
    case "setSummary":
      return operation.value === cv.summary;
    case "removeItem":
      return !cv[operation.section].some((item) => item.id === operation.id);
    case "updateExperience":
    case "updateEducation":
    case "updateCertification":
    case "updateSkillGroup":
    case "updateLanguage": {
      const item: Record<string, unknown> | undefined = cv[LISTS[operation.op]].find(({ id }) => id === operation.id);
      return !item || Object.entries(operation.patch).every(([key, value]) => equal(item[key], value));
    }
    default:
      // structure-rules.ts looks at these one after the other.
      return false;
  }
}

/** A line taken out of one place and written, word for word, in another by the same proposal. */
const goesElsewhere = (line: string, from: Operation, operations: Operation[]) =>
  operations.some((other) => other !== from && strings(other).some((text) => text.trim() === line.trim()));

/** Ids are ours, and a digit in them is not a fact. */
const withoutIds = (operation: Operation) => ({ ...operation, id: "", from: "", to: "", section: "", with: "", before: "", after: "" });

/**
 * What is wrong with a proposal, told to the model so it asks the person instead of showing it.
 * Small models sometimes propose before they have the facts, whatever the instructions say.
 */
export function proposalGap(proposal: Proposal, cv: Cv, said: string): string | null {
  // Ids are ours: their digits back nothing.
  const known = `${JSON.stringify(cv, (key, value) => (key === "id" ? undefined : value))}\n${said}`;
  const isKnown = (digits: string) => new RegExp(`(?<!\\d)${digits}(?!\\d)`).test(known);

  if (/\\u[0-9a-f]{4}/i.test(proposal.reason)) return "Write the accents of the reason as letters.";
  if (LEAKED_MARKUP.test(proposal.reason)) return "The reason has code in it. Write one plain sentence.";
  const open = jobLeftOpen(proposal.operations, cv, said);
  if (open) return `The earlier job is still open. Also set its end to "${open.end}" with updateExperience on "${open.id}".`;
  for (const operation of proposal.operations) {
    if (changesNothing(operation, cv)) {
      return `"${operation.op}" changes nothing, or its id is not in the CV. Propose only real changes.`;
    }
    const texts = strings(withoutIds(operation));
    if (texts.some((text) => /\\u[0-9a-f]{4}/i.test(text))) return "Some accents are escaped twice. Write the letters themselves.";
    if (texts.some((text) => PLACEHOLDER.test(text))) {
      return "The proposal has a placeholder. Ask the person for that fact.";
    }
    for (const text of texts) {
      const size = inventedSize(text, known);
      if (size) return `Nobody said "${size}". Leave the size out.`;
      const people = renamedPeople(text, known);
      if (people) return `Nobody said "${people}": they are only people. Say "people", or only the size of the team.`;
      for (const [percentage, digits] of text.matchAll(/(\d+(?:[.,]\d+)?)\s?%/g)) {
        if (!isKnown(digits.replace(".", "\\."))) return `Nobody gave the figure ${percentage}. Never invent figures.`;
      }
      for (const [year] of text.matchAll(/(?<!\d)(?:19|20)\d{2}(?!\d)/g)) {
        if (!isKnown(year) && !isKnown(year.slice(2)) && !RELATIVE_DATE.test(said)) {
          return `Nobody gave the year ${year}. Use only dates from the CV or the person. After a promotion, the earlier job ends on the start date of the new title.`;
        }
      }
    }
    const years = operation.op === "setSummary" ? operation.value.match(YEARS) : null;
    if (years && !saysYears(years[1], known)) return `Nobody said "${years[0]}". Do not count years of experience: leave the figure out.`;
    const title = operation.op === "setPerson" ? operation.patch.headline : operation.op === "addExperience" ? operation.item.role : operation.op === "updateExperience" ? operation.patch.role : operation.op === "setSummary" ? operation.value : null;
    const rank = title ? inventedRank(title, known) : null;
    if (rank) return `Nobody said "${rank}". Keep the title as the person gave it.`;
    const twice = operation.op === "setSummary" ? stutter(operation.value) : null;
    if (twice) return `The summary says "${twice}" twice in a few words. Write that sentence again, in correct grammar.`;
    const content = "item" in operation ? operation.item : "patch" in operation ? operation.patch : null;
    const before = operation.op === "updateExperience" ? (cv.experience.find(({ id }) => id === operation.id)?.bullets ?? []) : [];
    const verb =
      operation.op === "setSummary"
        ? inflatedVerb(operation.value, known)
        : operation.op === "addExperience"
          ? inflatedBullet([operation.item.role], operation.item.bullets, said)
          : operation.op === "updateExperience"
            ? inflatedBullet(before, operation.patch.bullets ?? [], said)
            : null;
    if (verb) return `"${verb}" claims more responsibility than the person told you. Keep the original verb, or ask what they really did.`;
    if (operation.op === "addLanguage" || operation.op === "updateLanguage") {
      const level = operation.op === "addLanguage" ? operation.item.level : operation.patch.level;
      if (level && inventedLevel(level, said)) return `Nobody gave the level "${level}". Send the language with an empty level, and ask for it in a later message.`;
    }
    const fresh = operation.op === "setSummary" ? [operation.value] : content && "bullets" in content ? (content.bullets ?? []).filter((bullet) => !before.includes(bullet)) : [];
    // A summary retells the whole CV, so what the CV only helps with counts too.
    const told = operation.op === "setSummary" ? known : said;
    const credit = fresh.flatMap((text) => takesCredit(text, told) ?? [])[0];
    if (credit) return `The person said "${credit}": they helped, they did not do it alone. Say that they helped.`;
    if (operation.op === "updateEducation" && operation.patch.details) {
      const old = cv.education.find(({ id }) => id === operation.id)?.details ?? "";
      const sense = lostSense([old], [operation.patch.details], said);
      if (sense) return `The new details drop "${sense.lost}". Keep it.`;
    }
    const stranger = inventedName(operation, known, said);
    if (stranger) return `Nobody said "${stranger}". Take it out.`;
    if (operation.op === "setSummary" && POLISH.test(lastWords(said))) {
      const sense = lostSense([cv.summary], [operation.value], said);
      if (sense) return `The new summary drops "${sense.lost}". Keep it.`;
    }
    if (content && "bullets" in content && content.bullets?.some((bullet) => !bullet.trim())) {
      return "The proposal has an empty bullet. Ask the person for what is missing.";
    }
    if (operation.op === "updateExperience" && operation.patch.bullets) {
      const dropped = lostBullet(before, operation.patch.bullets, said);
      if (dropped && !goesElsewhere(dropped, operation, proposal.operations)) return `This would erase "${dropped}" and nobody asked for that. Send the complete list: every bullet the job has now, plus the change.`;
      const lost = lostHelp(before, operation.patch.bullets, said);
      if (lost) return `The bullet "${lost}" says the person only helped. Copy that bullet exactly as it is and improve the others. Never mention this to the person or ask whether they did more than help. Send the corrected proposal with no text before it: the person does not see this check.`;
      const sense = lostSense(before, operation.patch.bullets, said);
      if (sense) return `The rewrite of "${sense.bullet}" drops "${sense.lost}". Keep it: it is part of what the person does.`;
      const task = inventedTask(before, operation.patch.bullets, said);
      if (task) return `Nobody said "${task}". Take it out. If the person did tell you, give it a bullet of its own.`;
    }
    if (operation.op === "updateExperience") {
      const job = cv.experience.find(({ id }) => id === operation.id);
      if (job && overwritesJob(job, operation.patch, said)) {
        return "This would erase the earlier job. Add the new one with addExperience and only set the end date of the earlier one.";
      }
    }
    if (operation.op === "updateExperience" && operation.patch.end) {
      const { id, patch } = operation;
      const company = cv.experience.find((job) => job.id === id)?.company;
      const promotion = proposal.operations.find((other) => other.op === "addExperience" && other.item.company === company);
      const start = promotion?.op === "addExperience" ? promotion.item.start : "";
      if (start && patch.end !== start && !said.toLowerCase().includes(month(patch.end!))) {
        return `The earlier job must end on "${start}", when the new title starts.`;
      }
    }
    if (operation.op === "addExperience") {
      const { role, company, start, bullets } = operation.item;
      const copied = bullets.find((bullet) => copiedDuty(bullet, cv, said));
      if (copied) return `"${copied}" belongs to an earlier job. Leave it out of the new one unless the person says they still do it.`;
      if (!role.trim() || (!company.trim() && !start.trim() && bullets.length === 0)) {
        return "The new job is missing its title, or everything else about it. Ask the person for one of them.";
      }
    }
  }
  return structureGap(proposal.operations, cv, said);
}
