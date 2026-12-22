import type { Lang } from "../lib/cv/schema";

export const LANG_COOKIE = "simon-lite-lang";

/** What the person chose before; if nothing, Spanish only when the browser prefers it over English. */
export function pickLang(chosen: string | undefined, accept: string | null): Lang {
  if (chosen === "es" || chosen === "en") return chosen;
  const wanted = (accept ?? "")
    .split(",")
    .map((entry) => {
      const [tag, ...options] = entry.trim().toLowerCase().split(";");
      const q = options.find((option) => option.trim().startsWith("q="));
      return { tag: tag.split("-")[0], q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter(({ tag, q }) => (tag === "es" || tag === "en") && q > 0)
    .sort((a, b) => b.q - a.q)[0];
  return wanted?.tag === "es" ? "es" : "en";
}
