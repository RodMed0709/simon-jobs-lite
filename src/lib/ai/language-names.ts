/** Names of languages come from a table, so "Italiano" never comes back from a translation as "Español". */

import type { Lang } from "../cv/schema";
import { langs, localeOf } from "../lang";
import { plain } from "../text";

const CODES = "es en fr de pt it zh ja ko ru ar hi nl sv da nb fi pl cs sk hu ro bg el tr uk he ca eu gl nah yua qu gn ay la fa ur bn pa ta vi th id ms sr hr sl lt lv et sq hy ka sw af eo".split(" ");
const names = Object.fromEntries(langs.map((lang) => {
  const own = new Intl.DisplayNames(localeOf[lang], { type: "language", fallback: "none" });
  return [lang, new Map(CODES.flatMap((code) => (own.of(code) ? [[code, own.of(code)!] as const] : [])))];
})) as Record<Lang, Map<string, string>>;

/** Read in any of the six, because a resume in one may name a language in another. The one it is written in goes first. */
function codeOf(name: string, from: Lang): string | null {
  const wanted = plain(name.trim());
  for (const lang of [from, ...langs]) for (const [code, own] of names[lang]) if (plain(own) === wanted) return code;
  return null;
}

/** The same language named in `to`, or null when the table does not have it. */
export function languageIn(name: string, from: Lang, to: Lang): string | null {
  const code = codeOf(name, from);
  const own = code && names[to].get(code);
  if (!own) return null;
  const starts = name.trim()[0];
  return starts === starts.toUpperCase() ? own[0].toUpperCase() + own.slice(1) : own;
}

/** True when both are names we know, and of two languages. */
export function changesLanguage(source: string, translated: string, from: Lang, to: Lang): boolean {
  const [a, b] = [codeOf(source, from), codeOf(translated, to)];
  return a !== null && b !== null && a !== b;
}
