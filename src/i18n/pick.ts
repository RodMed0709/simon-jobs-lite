import type { Lang } from "../lib/cv/schema";
import { isLang } from "../lib/lang";

export const LANG_COOKIE = "simon-lite-lang";

/** What the person chose before; if nothing, the language the browser prefers among ours, or English. */
export function pickLang(chosen: string | undefined, accept: string | null): Lang {
  if (isLang(chosen)) return chosen;
  const wanted = (accept ?? "")
    .split(",")
    .flatMap((entry) => {
      const [tag, ...options] = entry.trim().toLowerCase().split(";");
      const q = options.find((option) => option.trim().startsWith("q="));
      const lang = tag.split("-")[0];
      return isLang(lang) ? [{ lang, q: q ? Number(q.trim().slice(2)) : 1 }] : [];
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q)[0];
  return wanted?.lang ?? "en";
}
