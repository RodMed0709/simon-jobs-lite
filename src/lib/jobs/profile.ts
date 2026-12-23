/** Browser only. What the resume says that helps to find jobs. Only `words` and `country` ever leave, and the person sees both. */

import { concreteWords } from "../advice/words";
import type { Cv } from "../cv/schema";
import { langs, localeOf } from "../lang";
import { plain } from "../text";
import { SAME } from "./same-skills";
import { countries, MAX_WORDS, wordSchema, type Country } from "./schema";
import { levelIn, tradeOf, withoutRank, type Level } from "./titles";

export type Profile = {
  /** Titles to search for, the most recent first. */
  words: string[];
  country: Country | null;
  skills: string[];
  level: Level;
};

/** "Analista de datos en Empresa" and "Cook | Kitchen" keep only the job. */
function bareTitle(title: string): string {
  const job = title.split(/[|,;•·/(@]|\s[-–—]\s|\s(?:en|at|chez|bei|na|presso)\s/u)[0].trim();
  const bare = withoutRank(job);
  // "Tech Lead" without its rank is no job at all.
  return /^(?:tech|technical|team|project|product|shift|área|area|equipo|proyecto|turno)?$/iu.test(bare) ? job : bare;
}

function searchWords(cv: Cv): string[] {
  const titles = [cv.experience[0]?.role ?? "", cv.person.headline, ...cv.experience.slice(1, 4).map(({ role }) => role)];
  const private_ = new Set([...cv.person.name.split(/\s+/), ...cv.experience.flatMap(({ company }) => company.split(/\s+/))].map(plain).filter((word) => word.length > 3));
  const words = titles.flatMap((title) => {
    if (!title.trim()) return [];
    const trade = tradeOf(title);
    if (trade) return [trade.en, ...(cv.lang === "es" ? [trade.es] : [])];
    const bare = bareTitle(title);
    // A headline can be the name of the person or of the company.
    const isName = plain(bare).split(/\s+/).some((word) => private_.has(word));
    return !isName && bare.split(" ").length <= 4 && wordSchema.safeParse(bare).success ? [bare] : [];
  });
  return [...new Map(words.map((word) => [plain(word), word])).values()].slice(0, MAX_WORDS);
}

/** In nearly every resume and every ad: they say nothing about the fit. */
const COMMON = /^(?:communication|comunicacion|teamwork|trabajo en equipo|leadership|liderazgo|english|ingles|spanish|espanol|office|word|email|internet|organi[sz]ation|organizacion|responsabilidad|puntualidad|problem solving|solucion de problemas|time management|university|universidad|hospital|team|equipo|department|bachelor|master|research|the|and|solutions|architect|professional|administrator|associate|certified|vital|basico|avanzado|basic|advanced|francais|anglais|deutsch|englisch|portugues|italiano|inglese|travail en equipe|teamarbeit|teamfahigkeit|trabalho em equipe|lavoro di squadra|kommunikation|comunicacao|comunicazione|organisation|organizacao|organizzazione|puntualita|pontualidade|developer|engineer|manager|north|south|east|west|midwest)$/;
const HOW_WELL = /\s+(?:avanzad[oa]|intermedi[oa]|basic[oa]|básic[oa]|advanced|intermediate|basic)$/iu;

/** Things the lines of the resume mention in lower case, such as "nómina", kept as they are written there. */
function mentioned(text: string): string[] {
  const own = text.normalize("NFC");
  const base = plain(own);
  // Without accents the text must keep its length, or the places would not match.
  if (base.length !== own.length) return [];
  return SAME.flatMap((group) => {
    const found = group.map((form) => ({ form, at: base.search(new RegExp(`(?<!\\p{L})${form}(?!\\p{L})`, "u")) })).find(({ at }) => at >= 0);
    return found ? [own.slice(found.at, found.at + found.form.length).toLowerCase()] : [];
  });
}

function skills(cv: Cv): string[] {
  const listed = cv.skills.flatMap(({ items }) => items).flatMap((item) => item.split(/[,;()•|]|\s\/\s/));
  const names = new Set(
    [cv.person.name, cv.person.location, ...cv.experience.flatMap((job) => [job.company, job.location]), ...cv.education.map(({ school }) => school)]
      .flatMap((name) => name.split(/[^\p{L}\p{N}]+/u))
      .map(plain),
  );
  const said = [cv.summary, ...cv.experience.flatMap(({ bullets }) => bullets)]
    .flatMap(concreteWords)
    // Of a certification only its initials: "BLS", "CPA".
    .concat(cv.certifications.flatMap(({ name }) => name.match(/\b\p{Lu}{2,6}\b/gu) ?? []))
    .filter((word) => word.length > 2 && /^\p{L}/u.test(word) && !/^\p{Ll}\d+$/u.test(word) && !names.has(plain(word)));
  const all = [...listed.map((item) => item.trim().replace(HOW_WELL, "")), ...said, ...mentioned([cv.summary, ...cv.experience.flatMap(({ bullets }) => bullets)].join("\n"))].filter((item) => item && item.split(" ").length <= 4 && !COMMON.test(plain(item)));
  return [...new Map(all.reverse().map((item) => [plain(item).replace(/(?<=api)s$/, ""), item])).values()].reverse().slice(0, 80);
}

const yearsIn = (text: string) => (text.match(/\b(?:19|20)\d\d\b/g) ?? []).map(Number);

function level(cv: Cv, now: Date): Level {
  const said = levelIn(cv.experience[0]?.role || cv.person.headline);
  if (said !== null) return said;
  const starts = cv.experience.flatMap(({ start }) => yearsIn(start));
  const years = starts.length ? now.getFullYear() - Math.min(...starts) : 0;
  return years < 2 ? 0 : years < 7 ? 1 : 2;
}

const MEXICAN_STATES = /\b(?:cdmx|ciudad de mexico|jalisco|guadalajara|nuevo leon|monterrey|yucatan|puebla|queretaro|guanajuato|veracruz|oaxaca|chiapas|sonora|chihuahua|sinaloa|tijuana|quintana roo|michoacan|morelos|hidalgo|tabasco|estado de mexico)\b/;

function country(location: string): Country | null {
  const base = ` ${plain(location).replace(/[^\p{L}]+/gu, " ")} `;
  const named = countries.find((code) =>
    langs.some((lang) => base.includes(` ${plain(new Intl.DisplayNames(localeOf[lang], { type: "region" }).of(code) ?? code)} `)),
  );
  // "New Mexico" is not Mexico.
  if (named && !(named === "MX" && base.includes(" new mexico "))) return named;
  if (/,\s*[A-Z]{2}(?:\s+\d{5})?$/.test(location.trim()) || /\bU\.?S\.?A?\b/.test(location)) return "US";
  return MEXICAN_STATES.test(base) ? "MX" : null;
}

export const profileOf = (cv: Cv, now = new Date()): Profile => ({ words: searchWords(cv), country: country(cv.person.location), skills: skills(cv), level: level(cv, now) });
