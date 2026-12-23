/** Keeps rewrites and translations at the level of responsibility the person told. No model involved. */

/**
 * Verbs that claim authority, as stems without accents. A rewrite may not bring one in on its own:
 * "helped with inventory" must not come back as "managed inventory".
 */
const AUTHORITY = [
  ["supervis"],
  ["gestion"],
  ["coordin"],
  ["dirig", "dirij", "direct"],
  ["lider", "encabez", "led", "lead"],
  ["administr"],
  ["manag"],
  ["oversaw", "oversee"],
  ["spearhead"],
];

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The first word in `text` that claims an authority `known` never mentions. */
export function inflatedVerb(text: string, known: string): string | null {
  const base = plain(known);
  for (const word of plain(text).match(/\p{L}+/gu) ?? []) {
    const family = AUTHORITY.find((stems) => stems.some((stem) => (stem.length <= 4 ? word === stem : word.startsWith(stem))));
    if (family && !family.some((stem) => new RegExp(`(?<!\\p{L})${stem}${stem.length <= 4 ? "(?!\\p{L})" : ""}`, "u").test(base))) return word;
  }
  return null;
}

const HELPED = /(?<!\p{L})(ayud|apoy|colabor|particip|contribu|help|assist|support)/u;

const contentWords = (text: string) => new Set((plain(text).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 3 || /\d/.test(w)).map((w) => w.slice(0, 5)));

/** Which bullet of `after` each original became: the one that shares most words with it. */
function heirs(before: string[], after: string[]): (number | null)[] {
  return before.map((original, index) => {
    const old = contentWords(original);
    const shared = after.map((bullet) => [...contentWords(bullet)].filter((word) => old.has(word)).length);
    const best = Math.max(0, ...shared);
    return best > 0 ? shared.indexOf(best) : after.length === before.length ? index : null;
  });
}

/** True when "helped to" is gone, unless the person used the new verb in the chat. */
function dropsHelp(original: string, heir: string, said: string): boolean {
  if (!HELPED.test(plain(original)) || HELPED.test(plain(heir))) return false;
  const verb = plain(heir).match(/\p{L}+/u)?.[0] ?? "";
  return !(verb.length > 3 && plain(said).includes(verb.slice(0, 5)));
}

/** The original bullet whose "helped to" is gone: "Ayudé a capacitar" must not come back as "Capacité". */
export function lostHelp(before: string[], after: string[], said: string): string | null {
  const to = heirs(before, after);
  return before.find((original, i) => to[i] !== null && dropsHelp(original, after[to[i]!], said)) ?? null;
}

/** The first bullet with a verb stronger than the one it had, or than anything the person said. */
export function inflatedBullet(before: string[], after: string[], said: string): string | null {
  const to = heirs(before, after);
  for (const [index, bullet] of after.entries()) {
    const parents = before.filter((_, i) => to[i] === index);
    const verb = inflatedVerb(bullet, [...(parents.length > 0 ? parents : before), said].join("\n"));
    if (verb) return verb;
  }
  return null;
}

/** Puts back the original wherever a rewrite claims more than it said. The other bullets stay rewritten. */
export function restoreBullets(before: string[], after: string[], said: string): string[] {
  const to = heirs(before, after);
  return after.flatMap((bullet, index) => {
    const parents = before.filter((_, i) => to[i] === index);
    const tooStrong = inflatedVerb(bullet, [...(parents.length > 0 ? parents : before), said].join("\n"));
    return tooStrong || parents.some((original) => dropsHelp(original, bullet, said)) ? parents : [bullet];
  });
}

const IN_CHARGE = /(?<!\p{L})(manej|jef[ae]|encarg|responsab|gerent|cargo|charge|head|boss)/u;
const authority = (text: string) => inflatedVerb(text, "");

/** Same idea across languages: a translation may not claim an authority the original has no word for. */
export function inflatesTranslation(source: string, translated: string): boolean {
  if (HELPED.test(plain(source)) && !HELPED.test(plain(translated))) return true;
  return authority(translated) !== null && authority(source) === null && !IN_CHARGE.test(plain(source));
}
