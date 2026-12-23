/** Interface language: the saved choice, or the browser's. The CV has its own, in `cv.lang`. */

import { dictionaryOf, loadDictionary } from "../../i18n";
import { LANG_COOKIE } from "../../i18n/pick";
import type { Lang } from "../cv/schema";
import { isLang } from "../lang";

const LANG_KEY = "simon-lite:lang";
const langListeners = new Set<() => void>();
let shown: Lang | null = null;
/** The last one asked for: a slow download must not win over a later choice. */
let wanted: Lang | null = null;

/** The texts come first: the page changes when they are here, and stays as it is if they fail. */
async function show(lang: Lang) {
  wanted = lang;
  if (!dictionaryOf(lang)) await loadDictionary(lang).catch(() => {});
  if (wanted !== lang || shown === lang || !dictionaryOf(lang)) return;
  shown = lang;
  langListeners.forEach((listener) => listener());
}

export const uiLang = {
  get(): Lang {
    if (shown) return shown;
    let saved: unknown = null;
    try {
      saved = window.localStorage.getItem(LANG_KEY);
    } catch {}
    // The server already picked one from the browser's preferences, and its texts are here.
    const page = document.documentElement.lang.split("-")[0];
    shown = isLang(page) ? page : "en";
    if (isLang(saved) && saved !== shown) {
      if (dictionaryOf(saved)) shown = saved;
      else void show(saved);
    }
    return shown;
  },
  set(lang: Lang) {
    try {
      window.localStorage.setItem(LANG_KEY, lang);
    } catch {}
    // So the server can send the page in this language next time. It only holds the code of a language.
    document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
    void show(lang);
  },
  subscribe(listener: () => void) {
    langListeners.add(listener);
    return () => {
      langListeners.delete(listener);
    };
  },
};
