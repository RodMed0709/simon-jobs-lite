/** Interface language: the saved choice, or the browser's. The CV has its own, in `cv.lang`. */

import { LANG_COOKIE } from "../../i18n/pick";
import { langSchema, type Lang } from "../cv/schema";

const LANG_KEY = "simon-lite:lang";
const langListeners = new Set<() => void>();
let chosen: Lang | null = null;

export const uiLang = {
  get(): Lang {
    if (chosen) return chosen;
    let saved: unknown = null;
    try {
      saved = window.localStorage.getItem(LANG_KEY);
    } catch {}
    const parsed = langSchema.safeParse(saved);
    // The server already picked one from the browser's preferences; both have to agree.
    chosen = parsed.success ? parsed.data : document.documentElement.lang.startsWith("es") ? "es" : "en";
    return chosen;
  },
  set(lang: Lang) {
    chosen = lang;
    try {
      window.localStorage.setItem(LANG_KEY, lang);
    } catch {}
    // So the server can send the page in this language next time. It only holds "es" or "en".
    document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
    langListeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    langListeners.add(listener);
    return () => {
      langListeners.delete(listener);
    };
  },
};
