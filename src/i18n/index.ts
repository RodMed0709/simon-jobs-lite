/** The texts of the interface. Each language travels apart, so a visit only downloads the one it shows. */

import type { Lang } from "../lib/cv/schema";
import type { Dictionary } from "./es";

export type { Dictionary };

const files: Record<Lang, () => Promise<Dictionary>> = {
  es: () => import("./es").then(({ es }) => es),
  en: () => import("./en").then(({ en }) => en),
  fr: () => import("./fr").then(({ fr }) => fr),
  de: () => import("./de").then(({ de }) => de),
  pt: () => import("./pt").then(({ pt }) => pt),
  it: () => import("./it").then(({ it }) => it),
};

const loading: Partial<Record<Lang, Promise<Dictionary>>> = {};
const loaded: Partial<Record<Lang, Dictionary>> = {};

/** The same promise every time, so React can wait for it. A failed download is tried again. */
export function loadDictionary(lang: Lang): Promise<Dictionary> {
  return (loading[lang] ??= files[lang]().then(
    (dictionary) => (loaded[lang] = dictionary),
    (error: unknown) => {
      delete loading[lang];
      throw error;
    },
  ));
}

/** The texts, if they are already here. */
export const dictionaryOf = (lang: Lang): Dictionary | undefined => loaded[lang];
