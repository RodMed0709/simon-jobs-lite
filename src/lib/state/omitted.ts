import type { Cv } from "../cv/schema";
import { plain, strings } from "../text";

const MAX_SHOWN = 12;
const HEADING = /^(?:(?:work|professional) experience|professional summary|(?:academic )?education|(?:technical )?skills|experiencia (?:laboral|profesional)|perfil profesional|formacion academica|datos personales)\W*$/;
const tokens = (text: string) =>
  (plain(text).match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length > 3 || /\d/.test(word));

/** Lines of the file that did not make it to the CV, so nothing goes missing in silence. */
export function omittedLines(file: string, cv: Cv): string[] {
  const known = new Set(strings({ ...cv, sectionOrder: [] }).flatMap(tokens));
  const lines = file.split(/\n+/).map((line) => line.replace(/\s+/g, " ").trim()).filter((line) => {
    const words = tokens(line);
    // One or two loose words are a heading or a page number.
    if (words.length < 2 || HEADING.test(plain(line)) || /^(?:p[aá]gina|page)\s+\d+/i.test(line)) return false;
    return words.filter((word) => known.has(word)).length < words.length / 2;
  });
  return [...new Set(lines)].slice(0, MAX_SHOWN).map((line) => line.slice(0, 200));
}
