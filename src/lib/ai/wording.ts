/** Keeps rewrites and translations at the level of responsibility the person told. No model involved. */

import { plain } from "../text";
import { addedFrequency, asksForChange, lostSenses } from "./sense";

const word = (source: string) => new RegExp(`(?<!\\p{L})(?:${source})`, "u");

/**
 * The lists read every language at once: a text may be in one and its source in another. Each line after the first
 * adds French, German, Portuguese and Italian. Words that mean something else in Spanish or English stay out
 * ("chef" alone is a cook, "leite" is milk), so those lists catch less.
 */
const either = (...lines: string[]) => lines.join("|");

const LEAD = either("dirig|dirij|direct(?!ament|ly|a(?!\\p{L})|o(?!\\p{L})|[ao]s(?!\\p{L}))|lider|encabe[zc]|led(?!\\p{L})|lead(?:s|er|ing|ership)?(?!\\p{L})|headed|heading|spearhead",
  "encadr[ea]|pilote(?!d)|chapeaut|mene (?:une? |l')(?:equipe|projet)|geleitet|leitet|leite(?:n)? (?:das|die|den|ein)|leitung|leiter(?:in)?(?!\\p{L})|gefuhrt|fuhr(?:e|t|te|ten) (?:(?:das|die|den|eine?|einen) )?(?:\\p{L}+ )?(?:team|abteilung|gruppe|filiale|mitarbeit)|chefi(?:ei|ou|ar|o(?!\\p{L}))|comand(?:ei|ou|ar(?!\\p{L}))|guid(?:ato|avo|are|ai|o (?:una?|il|la|lo|i|gli|le|l')|a (?:una|il|lo|gli))(?!\\p{L})|dirett(?:o|ore|rice)(?!\\p{L})|diretto(?:re)?|diriger",
);
// A nurse who "administers medication" manages nobody.
const MANAGE = either("gestion|administr(?!\\p{L}*\\s+(?:\\p{L}+\\s+)?(?:medic|medec|dos[ei]|vacun|vaccin|tratam|treatm|insulin|suero|oxig|oxyg|iv(?!\\p{L})))(?<!medication administr)|manag(?!ement)",
  "gere(?:r|s|e|es)?(?!\\p{L})|verwalt|gesteuert|steuer(?:te|n) (?:das|die|den|ein)|gerenci(?:ei|ou|ar|ando|o(?!\\p{L}))|geri(?!\\p{L})|gerir|gest(?:ito|ivo|ire|isco|endo)(?!\\p{L})",
);
const SUPERVISE = either("supervis|oversaw|oversee", "beaufsichtig|uberwach");
const COORDINATE = either("coordin", "koordin|coorden(?:ei|ou|ar|ando|acao|o(?!\\p{L})|ador)|coordonn");
const CHARGE = either("jef[ae]|gerent|encargad|responsable (?:de|del)|a cargo|responsible for|in charge|head of|boss",
  "responsable d'|en charge de|chef(?:fe)? (?:de (?!cuisine|partie)|d')|verantwort|zustandig|chefe(?!\\p{L})|responsavel|encarregad|responsabile|capo(?!\\p{L})|incaricat",
);
// In Mexico "llevaba al equipo" or "traia un grupo" is being in charge of it.
const CARRIED = "(?:llev|tra[ij])\\p{L}*\\s+(?:al?|el|la|un|una|mi)\\s+(?:equipo|grupo|cuadrilla|personal|gente)";
const MULTIPLY = either("duplique|duplico|triplique|triplico|doubled|tripled|quadrupled", "(?:ai|a|avons|ont) (?:double|triple)(?!\\p{L})|verdoppel|verdreifach|dup?liquei|duplicou|dobr(?:ei|ou)|triplicou|raddoppiat|triplicat[oa]");

/**
 * Verbs that claim authority, and the words that already say as much in any language. A rewrite may not
 * bring one in on its own: "helped with inventory" must not come back as "managed inventory".
 */
const CLAIMS: { claim: RegExp; backed: RegExp }[] = [
  { claim: word(LEAD), backed: word(`${LEAD}|${CHARGE}|${CARRIED}|manag`) },
  { claim: word(MANAGE), backed: word(`${MANAGE}|management|manej|dirig|dirij|supervis|gestao|gestione|leit|${CHARGE}`) },
  { claim: word(SUPERVISE), backed: word(`${SUPERVISE}|${CHARGE}|manag`) },
  { claim: word(COORDINATE), backed: word(COORDINATE) },
  { claim: word(CHARGE), backed: word(`${CHARGE}|${LEAD}|${SUPERVISE}|${CARRIED}|manag`) },
  { claim: word(MULTIPLY), backed: word(`${MULTIPLY}|dobl|double|triple|duplic|triplic|doppel|dobr|doppi`) },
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
const HELP = either("ayud(?!ant)|apoy|colabor|particip|contribu|help(?! ?desk)|assist(?!an)|support(?:ed|ing)",
  "aider(?!\\p{L})|aidais|aidant(?!\\p{L})|(?:ai|a|avons) aide(?!\\p{L})|j'aide(?!\\p{L})|aide (?:(?:parfois|souvent|aussi|regulierement) )?(?:a|au|aux|les|la|le|des|mon|ma|mes|notre|nos|une?)(?!\\p{L})|soutenu|epaule[er]?(?!\\p{L})|main[- ]forte|soutien(?!\\p{L})|collabore(?!d)|collaborat[oa](?!\\p{L})|half (?:bei|den|dem|der|beim|mit|neue)|helfe(?!\\p{L})|hilf|mithilfe|geholfen|unterstutz|mitgewirkt|mitgearbeitet|beteilig|ajud(?!ante)|apoi(?:ei|ou|ar|o(?!\\p{L})|ando)|aiut(?!ante)|supporto|supportat|affianc",
);
const HELPED = new RegExp(`(?<!\\p{L})(?:${HELP})|^(?:support|aide|seconde)(?!\\p{L})`, "u");
const HELPED_CLAUSE = new RegExp(`(?<!\\p{L})(?:${HELP})\\p{L}*(?:\\s+\\p{L}+){0,3}`, "gu");
const DENIED = /(?<!\p{L})(?:no|not|never|nunca|didn't|don't|pas|jamais|nicht|nie|nao|non)\s+(?:(?:me|se|lo|la|los|las|yo)\s+)?\p{L}+/gu;

/** What the person claims as their own: without what they only helped with, or said they do not do. */
const claimedBy = (said: string) => plain(said).replace(HELPED_CLAUSE, " ").replace(DENIED, " ");

const contentWords = (text: string) =>
  new Set((plain(text).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => (w.length > 3 || /\d/.test(w)) && !HELPED.test(w)).map((w) => w.slice(0, 5)));

/**
 * Which bullet of `after` each original became: the one that shares most words with it. Null when it was
 * taken out. A bullet that stays as it was is nobody else's rewrite.
 */
export function heirs(before: string[], after: string[]): (number | null)[] {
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

const clauses = (text: string) => text.split(/[,;]|\s(?:y|e|and|et|und|&)\s/iu).filter((clause) => clause.trim());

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

/** What a rewrite drops from the bullets it replaces: "every day", "only", a figure. Null when the person asked for the change. */
export function lostSense(before: string[], after: string[], said: string): { bullet: string; lost: string } | null {
  if (asksForChange(said)) return null;
  const to = heirs(before, after);
  for (const [i, bullet] of before.entries()) {
    const lost = to[i] === null ? [] : lostSenses(bullet, after[to[i]!]);
    if (lost.length > 0) return { bullet, lost: lost[0] };
  }
  return null;
}

/** The same, for the card: every loss counts, because the person decides. */
export function allLostSenses(before: string[], after: string[]): string[] {
  const to = heirs(before, after);
  return before.flatMap((bullet, i) => (to[i] === null ? [] : lostSenses(bullet, after[to[i]!]))).filter((lost) => !/^\d/.test(lost));
}

/** A new text that takes the credit for what the person said they only helped with: "helped train 3 people" as "Trained 3 people". */
export function takesCredit(text: string, told: string): string | null {
  const clausesTold = told.split(/[\n.;,]|\s(?:y|and|pero|but|et|und|mais|aber|ma)\s/iu);
  const helped = clausesTold.filter((clause) => HELPED.test(plain(clause)));
  const own = clausesTold.filter((clause) => !HELPED.test(plain(clause)));
  for (const part of text.split(/[\n.;]/)) {
    if (!part.trim() || HELPED.test(plain(part))) continue;
    const words = contentWords(part);
    const shares = (clause: string) => [...contentWords(clause)].filter((w) => words.has(w)).length;
    const source = helped.find((clause) => shares(clause) >= Math.max(2, contentWords(clause).size / 2));
    // They may also have said that they do it themselves.
    if (source && !own.some((clause) => shares(clause) >= shares(source))) return source.trim();
  }
  return null;
}

/** Puts back the original wherever a rewrite claims more than it said, or drops part of what it said. The other bullets stay rewritten. */
export function restoreBullets(before: string[], after: string[], said: string): string[] {
  const to = heirs(before, after);
  return after.flatMap((bullet, index) => {
    const parents = parentsOf(before, to, index);
    const tooStrong = inflatedVerb(bullet, backing(before, parents, said));
    const softened = !asksForChange(said) && parents.some((original) => lostSenses(original, bullet).length > 0);
    const oftener = parents.length > 0 && addedFrequency(bullet, [...parents, said].join("\n"));
    return tooStrong || softened || oftener || addedTask(parents, bullet, said) || parents.some((original) => dropsHelp(original, bullet, said)) ? parents : [bullet];
  });
}

/** "Own the model" is being responsible for it. Plain CHARGE does not know the verb, which is also an adjective: "their own". */
const OWNS = /^(?:i )?(?:own|owns|owned|owning)(?!\p{L})|(?:took|take|taking|full|have|had) ownership/u;
const IN_CHARGE = word(`${CHARGE}|responsab|me hice cargo|verantwort|zustandig|encarreg|incaricat|chef|manager|\\p{L}*leit(?:et|ung|er)|own(?:s|ed|ing|ership)?(?!\\p{L})`);

/** The original answers for something, and the translation only works on it. */
export const dropsCharge = (source: string, translated: string) =>
  (OWNS.test(plain(source)) || /^(?:soy |fui )?responsable d[e']|^me hice cargo|^(?:sou |fui )?responsavel|^(?:sono )?responsabile|^(?:ich bin )?verantwortlich/u.test(plain(source))) && !IN_CHARGE.test(plain(translated));

/** A translation may not claim an authority the original has no word for, nor drop "helped to". */
export function inflatesTranslation(source: string, translated: string): boolean {
  if (OWNS.test(plain(source))) return inflatedVerb(translated, `${source}\nresponsable de`) !== null;
  if (HELPED.test(plain(source)) && !HELPED.test(plain(translated))) return true;
  return inflatedVerb(translated, "") !== null && inflatedVerb(source, "") === null && !word("(?!begleit|anleit)\\p{L}*leit(?:er|ung)|manej|management|responsab|charge|head|betreu|responsav|verantwort|cura(?!\\p{L})").test(plain(source));
}

const ASKED_TO_CUT = /quit|borr|elimin|sac(?:a|ar)\b|cort|resum(?:i|el|a)|junt|menos|un solo|remov|delet|drop|tak\w* out|short|merg|combin|trim|cut\b/;
const ASKED_TO_CUT_MORE = /(?<!\p{L})(?:supprim|enlev|retir(?:e|er|ez) (?:le|la|les|ce|cette)|raccourc|moins|plus court|streich|entfern|losch|kurze|weniger|zusammenfass|tir(?:a|ar|e) (?:o|a|os|as|isso|ess[ea])(?!\p{L})|encurt|apag(?:a|ue|ar)|diminu|togli|accorci|rimuov|meno(?!\p{L})|unisc)/u;

/** A bullet that a rewrite leaves out, when the person's last words did not ask to take anything away. */
export function lostBullet(before: string[], after: string[], said: string): string | null {
  if (after.length >= before.length || [ASKED_TO_CUT, ASKED_TO_CUT_MORE].some((asked) => asked.test(plain(said.trim().split("\n").slice(-3).join("\n"))))) return null;
  const stems = (text: string) => [...new Set((plain(text).match(/\p{L}{4,}|\d+/gu) ?? []).map((word) => word.slice(0, 5)))];
  const kept = new Set(after.flatMap(stems));
  return before.find((bullet) => stems(bullet).length > 0 && stems(bullet).filter((stem) => kept.has(stem)).length < stems(bullet).length / 3) ?? null;
}
