/** Tells facts that only changed language from facts that need checking. */

import type { Sources } from "../cv/contracts";
import type { Cv } from "../cv/schema";
import { findUnsupported } from "../verify";
import { extractQuantities } from "../verify/numbers";
import { fold } from "../verify/text";
import { getAt } from "./paths";

const values = (text: string, lang: Cv["lang"]) => extractQuantities(fold(text), lang).flatMap((quantity) => quantity.values);

/**
 * Values that raise a flag only because they are now in another language: the same field was fine before.
 * The server already compared digits, names and links; a number written as a word is compared here.
 */
export function onlyTranslated(before: Cv, after: Cv, sources: Sources): string[] {
  const alreadyFlagged = new Set(findUnsupported(before, sources).map((flag) => flag.path));
  return findUnsupported(after, sources)
    .filter((flag) => {
      if (alreadyFlagged.has(flag.path)) return false;
      if (flag.kind !== "number") return true;
      const original = values(String(getAt(before, flag.path) ?? ""), before.lang);
      return values(flag.value, after.lang).some((value) => original.includes(value));
    })
    .map((flag) => flag.value);
}
