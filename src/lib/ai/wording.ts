/** Keeps rewrites and translations at the level of responsibility the person told. No model involved. */

import { plain } from "../text";

const word = (source: string) => new RegExp(`(?<!\\p{L})(?:${source})`, "u");

const LEAD = "dirig|dirij|direct(?!ament|ly|a(?!\\p{L})|o(?!\\p{L})|[ao]s(?!\\p{L}))|lider|encabe[zc]|led(?!\\p{L})|lead(?:s|er|ing|ership)?(?!\\p{L})|headed|heading|spearhead";
const MANAGE = "gestion|administr|manag(?!ement)";
const SUPERVISE = "supervis|oversaw|oversee";
const COORDINATE = "coordin";
const CHARGE = "jef[ae]|gerent|encargad|responsable (?:de|del)|a cargo|responsible for|in charge|head of|boss";
const MULTIPLY = "duplique|duplico|triplique|triplico|doubled|tripled|quadrupled";

/**
 * Verbs that claim authority, and the words that already say as much in either language. A rewrite may not
 * bring one in on its own: "helped with inventory" must not come back as "managed inventory".
 */
const CLAIMS: { claim: RegExp; backed: RegExp }[] = [
  { claim: word(LEAD), backed: word(`${LEAD}|${CHARGE}|manag`) },
  { claim: word(MANAGE), backed: word(`${MANAGE}|management|manej|dirig|dirij|supervis|${CHARGE}`) },
  { claim: word(SUPERVISE), backed: word(`${SUPERVISE}|${CHARGE}|manag`) },
  { claim: word(COORDINATE), backed: word(COORDINATE) },
  { claim: word(CHARGE), backed: word(`${CHARGE}|${LEAD}|${SUPERVISE}|manag`) },
  { claim: word(MULTIPLY), backed: word(`${MULTIPLY}|dobl|double|triple|duplic|triplic`) },
];

/** The first word in `text` that claims an authority `known` never mentions. */
export function inflatedVerb(text: string, known: string): string | null {
  const [claimed, base] = [plain(text), plain(known)];
  for (const { claim, backed } of CLAIMS) {
    const at = claimed.search(claim);
    if (at >= 0 && !backed.test(base)) return claimed.slice(at).match(/^\p{L}+/u)![0];
  }
  return null;
}

// "Customer support", "assistant" and "help desk" are names of jobs, not of helping.
const HELP = "ayud(?!ant)|apoy|colabor|particip|contribu|help(?! ?desk)|assist(?!an)|support(?:ed|ing)";
const HELPED = new RegExp(`(?<!\\p{L})(?:${HELP})|^support(?!\\p{L})`, "u");
const HELPED_CLAUSE = new RegExp(`(?<!\\p{L})(?:${HELP})\\p{L}*(?:\\s+\\p{L}+){0,3}`, "gu");
const DENIED = /(?<!\p{L})(?:no|not|never|nunca|didn't|don't)\s+(?:(?:me|se|lo|la|los|las|yo)\s+)?\p{L}+/gu;

/** What the person claims as their own: without what they only helped with, or said they do not do. */
const claimedBy = (said: string) => plain(said).replace(HELPED_CLAUSE, " ").replace(DENIED, " ");

const contentWords = (text: string) =>
  new Set((plain(text).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => (w.length > 3 || /\d/.test(w)) && !HELPED.test(w)).map((w) => w.slice(0, 5)));

/**
 * Which bullet of `after` each original became: the one that shares most words with it. Null when it was
 * taken out. A bullet that stays as it was is nobody else's rewrite.
 */
function heirs(before: string[], after: string[]): (number | null)[] {
  const taken = new Set(after.flatMap((bullet, i) => (before.includes(bullet) ? [i] : [])));
  return before.map((original, index) => {
    const same = after.indexOf(original);
    if (same >= 0) return same;
    const old = contentWords(original);
    const shared = after.map((bullet, i) => (taken.has(i) ? 0 : [...contentWords(bullet)].filter((w) => old.has(w)).length));
    const best = Math.max(0, ...shared);
    if (best > 0 && best >= old.size / 2) return shared.indexOf(best);
    return after.length === before.length && !taken.has(index) ? index : null;
  });
}

/** True when "helped to" is gone, unless the person used the new verb in the chat. */
function dropsHelp(original: string, heir: string, said: string): boolean {
  if (!HELPED.test(plain(original)) || HELPED.test(plain(heir))) return false;
  const verb = plain(heir).match(/\p{L}+/u)?.[0] ?? "";
  return !(verb.length > 3 && claimedBy(said).includes(verb.slice(0, 5)));
}

/** The original bullet whose "helped to" is gone: "Ayudé a capacitar" must not come back as "Capacité". */
export function lostHelp(before: string[], after: string[], said: string): string | null {
  const to = heirs(before, after);
  return before.find((original, i) => to[i] !== null && dropsHelp(original, after[to[i]!], said)) ?? null;
}

const clauses = (text: string) => text.split(/[,;]|\s(?:y|e|and|&)\s/iu).filter((clause) => clause.trim());

/** A part of a rewritten bullet that nobody told: "do inventory" must not come back as "do inventory and report shortages". */
function addedTask(parents: string[], bullet: string, said: string): string | null {
  const parts = clauses(bullet);
  if (parents.length === 0 || parts.length <= parents.flatMap(clauses).length) return null;
  const told = contentWords([...parents, said].join("\n"));
  const isNew = (part: string) => {
    const words = [...contentWords(part)];
    return words.length > 0 && !words.some((w) => told.has(w));
  };
  return parts.find(isNew)?.trim() ?? null;
}

const parentsOf = (before: string[], to: (number | null)[], index: number) => before.filter((_, i) => to[i] === index);
const backing = (before: string[], parents: string[], said: string) => [...(parents.length > 0 ? parents : before), claimedBy(said)].join("\n");

/** The first verb stronger than the one its bullet had, or than anything the person said. */
export function inflatedBullet(before: string[], after: string[], said: string): string | null {
  const to = heirs(before, after);
  for (const [index, bullet] of after.entries()) {
    const verb = inflatedVerb(bullet, backing(before, parentsOf(before, to, index), said));
    if (verb) return verb;
  }
  return null;
}

/** The first task that a rewrite added to a bullet without the person having told it. */
export function inventedTask(before: string[], after: string[], said: string): string | null {
  const to = heirs(before, after);
  return after.flatMap((bullet, index) => addedTask(parentsOf(before, to, index), bullet, said) ?? [])[0] ?? null;
}

/** Puts back the original wherever a rewrite claims more than it said. The other bullets stay rewritten. */
export function restoreBullets(before: string[], after: string[], said: string): string[] {
  const to = heirs(before, after);
  return after.flatMap((bullet, index) => {
    const parents = parentsOf(before, to, index);
    const tooStrong = inflatedVerb(bullet, backing(before, parents, said));
    return tooStrong || addedTask(parents, bullet, said) || parents.some((original) => dropsHelp(original, bullet, said)) ? parents : [bullet];
  });
}

/** A translation may not claim an authority the original has no word for, nor drop "helped to". */
export function inflatesTranslation(source: string, translated: string): boolean {
  if (HELPED.test(plain(source)) && !HELPED.test(plain(translated))) return true;
  return inflatedVerb(translated, "") !== null && inflatedVerb(source, "") === null && !word("manej|responsab|charge|head").test(plain(source));
}

const ASKED_TO_CUT = /quit|borr|elimin|sac(?:a|ar)\b|cort|resum|junt|menos|un solo|remov|delet|drop|tak\w* out|short|merg|combin|trim|cut\b/;

/** A bullet that a rewrite leaves out, when the person's last words did not ask to take anything away. */
export function lostBullet(before: string[], after: string[], said: string): string | null {
  if (after.length >= before.length || ASKED_TO_CUT.test(plain(said.trim().split("\n").slice(-3).join("\n")))) return null;
  const stems = (text: string) => [...new Set((plain(text).match(/\p{L}{4,}|\d+/gu) ?? []).map((word) => word.slice(0, 5)))];
  const kept = new Set(after.flatMap(stems));
  return before.find((bullet) => stems(bullet).length > 0 && stems(bullet).filter((stem) => kept.has(stem)).length < stems(bullet).length / 3) ?? null;
}
