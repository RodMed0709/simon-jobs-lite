/** What each language is called and how the browser, Word and Intl know it. */

import { langSchema, type Lang } from "./cv/schema";

export const langs: readonly Lang[] = langSchema.options;

/** Each one named in itself, so people find theirs whatever language the page is in. */
export const langNames: Record<Lang, string> = {
  es: "Español",
  en: "English",
  fr: "Français",
  de: "Deutsch",
  pt: "Português (Brasil)",
  it: "Italiano",
};

/** For the instructions of the model. */
export const englishNames: Record<Lang, string> = {
  es: "Mexican Spanish",
  en: "English",
  fr: "French",
  de: "German",
  pt: "Brazilian Portuguese",
  it: "Italian",
};

export const localeOf: Record<Lang, string> = { es: "es-MX", en: "en-US", fr: "fr-FR", de: "de-DE", pt: "pt-BR", it: "it-IT" };

/** The `lang` of the page. English has no region there. */
export const htmlLang = (lang: Lang) => (lang === "en" ? "en" : localeOf[lang]);

export const isLang = (code: unknown): code is Lang => langSchema.safeParse(code).success;

/** Spanish and English came first, and some checks know them better than the rest. */
export const isFirstPair = (lang: Lang | null) => lang === "es" || lang === "en";

/** Where a narrow column may break the long section names of German: "Berufs-erfahrung", never "Berufserfahr-ung". */
export const breakable = (name: string) =>
  name.replace(/(\p{L}{4,})(erfahrung|kenntnisse|fähigkeiten|veröffentlichung|abschlüsse|bildung|tätigkeit)/gu, "$1\u00ad$2");
