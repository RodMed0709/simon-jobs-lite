/** Publications asked for by an ad, and the ones the CV lists. An award at a conference is not a paper in it. */

import type { Cv, CustomSection } from "../cv/schema";
import { plain, strings } from "../text";

const PAPERS = /publicaci|publicati|peer.?review|veroffentlichung|publicac|pubblicazion|(?<!\p{L})papers?(?!\p{L})|artigos? cient|articoli scient|articles? scient|articulos? (?:cient|arbitr|publicad|en revist)/u;
const NOT_PAPERS = /social|redes|blog|(?<!\p{L})ads?(?!\p{L})/u;

export const asksForPapers = (what: string) => PAPERS.test(plain(what)) && !NOT_PAPERS.test(plain(what));

/** A section whose title says that it lists publications. */
export const listsPapers = ({ title, entries }: CustomSection) => PAPERS.test(plain(title)) && entries.length > 0;

/** Each paper on its own: the lines of those sections, and any other text that calls itself a publication. */
export function papersIn(cv: Cv): string[] {
  const listed = cv.custom.filter(listsPapers).flatMap(({ entries }) =>
    entries.flatMap(({ title, subtitle, bullets }) => (title.trim() ? [[title, subtitle].filter((text) => text.trim()).join(", "), ...bullets] : bullets)));
  const others = strings([cv.summary, cv.experience.map(({ bullets }) => bullets), cv.education.map(({ details }) => details)]);
  return [...listed, ...others.filter((text) => /publicaci|publicati|(?<!\p{L})(?:published|publique|papers?)(?!\p{L})/u.test(plain(text)))].filter((text) => text.trim());
}
