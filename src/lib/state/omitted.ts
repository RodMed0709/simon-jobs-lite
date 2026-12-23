import type { Cv } from "../cv/schema";

const MAX_SHOWN = 12;
const tokens = (text: string) =>
  (text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length > 3 || /\d/.test(word));

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
}

/** Lines of the file that did not make it to the CV, so nothing goes missing in silence. */
export function omittedLines(file: string, cv: Cv): string[] {
  const known = new Set(strings({ ...cv, sectionOrder: [] }).flatMap(tokens));
  const lines = file.split(/\n+/).map((line) => line.replace(/\s+/g, " ").trim()).filter((line) => {
    const words = tokens(line);
    // One or two loose words are a heading or a page number.
    if (words.length < 2 || /^(?:p[aá]gina|page)\s+\d+/i.test(line)) return false;
    return words.filter((word) => known.has(word)).length < words.length / 2;
  });
  return [...new Set(lines)].slice(0, MAX_SHOWN).map((line) => line.slice(0, 200));
}
