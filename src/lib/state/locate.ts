/** Finds the place of the page that a piece of advice talks about. */

import type { Match } from "../advice/schema";
import type { Cv, SectionKey, SectionRef } from "../cv/schema";
import { itemsOf } from "../cv/structure";
import { words } from "../verify/text";
import { fieldsOf, itemFields, itemPath } from "./fields";
import type { Range } from "./marks";

/** `blocks` are ids of blocks or paths of fields. `text` is "" when the place itself is what matters. */
export type Spot = { blocks: string[]; text: string };

/** One plain character for each one of the text, and where it was. */
function folded(text: string): { plain: string; at: number[] } {
  let plain = "";
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const base = text[i].normalize("NFD")[0].toLowerCase()[0];
    // Accents written apart, and the second of two spaces.
    if (/[\u0300-\u036f]/.test(base)) continue;
    const char = /\s/.test(base) ? " " : /[\u2010-\u2015\u2212]/.test(base) ? "-" : /[\u2018\u2019\u00b4`]/.test(base) ? "'" : /[\u201c\u201d]/.test(base) ? '"' : base;
    if (char === " " && (plain === "" || plain.endsWith(" "))) continue;
    plain += char;
    at.push(i);
  }
  return { plain, at };
}

/** Where `wanted` is in `text`, whatever its accents, capitals and spaces. */
export function findText(text: string, wanted: string): Range | null {
  const { plain, at } = folded(text);
  const needle = folded(wanted).plain.trim().replace(/^["'.\s]+|["'.,;\s]+$/g, "");
  if (!needle) return null;
  const letter = /[\p{L}\p{N}]/u;
  let start = plain.indexOf(needle);
  // "Java" is not in "JavaScript", unless that is all there is.
  for (let next = start; next >= 0; next = plain.indexOf(needle, next + 1)) {
    if (letter.test(plain[next - 1] ?? "") || letter.test(plain[next + needle.length] ?? "")) continue;
    start = next;
    break;
  }
  return start < 0 ? null : [at[start], at[start + needle.length - 1] + 1];
}

export function spotOfQuote(cv: Cv, quote: string): Spot | null {
  const field = quote ? fieldsOf(cv).find(({ text }) => findText(text, quote)) : undefined;
  return field ? { blocks: [field.block], text: quote } : null;
}

const topics: [SectionKey, RegExp][] = [
  ["languages", /\b(languages?|idiomas?|bilingual|bilingue|fluent|english|ingles|spanish|espanol|french|frances|german|aleman|portuguese|portugues|langues?|sprachen?|sprachkenntnisse|linguas?|lingue|anglais|englisch|inglese|espagnol|spanisch|spagnolo|allemand|deutsch|tedesco|italien|italiano)\b/],
  ["certifications", /\b(certificat\w*|certified|certificad\w*|licenses?|licencias?|zertifi\w*|certifica\w*|weiterbildung\w*)\b/],
  ["education", /\b(education|educacion|degrees?|bachelor\w*|masters?|phd|doctorado|maestria|licenciatura|titulo universitario|estudios|school|escuela|university|universidad|carrera|formations?|etudes|diplomes?|ecole|universite|ausbildung|studium|abschluss|schule|universitat|formacao|faculdade|escola|universidade|graduacao|istruzione|formazione|studi|laurea|scuola|universita)\b/],
  ["skills", /\b(skills?|habilidades|aptitudes|tools|herramientas|technologies|tecnologias|conocimientos|competences?|outils|kenntnisse|fahigkeiten|werkzeuge|ferramentas|conhecimentos|competenze|strumenti)\b/],
  ["summary", /\b(summary|resumen|perfil|profile|profil|kurzprofil|zusammenfassung|resumo|profilo|sommario)\b/],
  ["experience", /\b(experience|experiencia|years?|anos|jobs?|work|trabajos?|puestos?|roles?|achievements?|logros?|bullets?|responsibilities|led|leadership|liderazgo|management|experiences|travail|postes?|emplois?|erfahrung|berufserfahrung|arbeit|stellen?|punkte?|trabalhos?|empregos?|cargos?|vagas?|itens|esperienz[ae]|lavor[oi]|ruol[oi]|punt[oi])\b/],
];

const contact: [string, RegExp][] = [
  ["person.phone", /\b(phone|telefono|celular|telephone|telefon\w*|handynummer|telefone|cellulare)\b/],
  ["person.email", /\b(e ?mail|correo)\b/],
  ["person.location", /\b(city|ciudad|location|ubicacion|ville|stadt|wohnort|cidade|citta)\b/],
  ["person.headline", /\b(headline|occupation|ocupacion|titular|metier|profession|beruf|profissao|ocupacao|professione)\b/],
  ["person", /\b(links?|enlaces?|linkedin|github|portfolio|portafolio|contact|contacto|liens?|coordonnees|kontakt\w*|contato|contatt[oi])\b/],
];

const shows = (cv: Cv, section: SectionRef) => cv.sectionOrder.includes(section);

function sectionAbout(cv: Cv, text: string): SectionRef | null {
  const own = cv.custom.find(({ id, title }) => words(title) && ` ${text} `.includes(` ${words(title)} `) && shows(cv, `custom.${id}`));
  return own ? `custom.${own.id}` : (topics.find(([section, about]) => shows(cv, section) && about.test(text))?.[0] ?? null);
}

/** How much of a name is said in a text: letters of its longest run of words. One loose word has to be the whole name. */
function said(name: string, text: string): number {
  const parts = words(name).split(" ").filter(Boolean);
  let best = 0;
  for (let from = 0; from < parts.length; from++) {
    for (let to = parts.length; to > from; to--) {
      const run = parts.slice(from, to).join(" ");
      if ((to - from > 1 || parts.length === 1) && run.length > 2 && ` ${text} `.includes(` ${run} `)) best = Math.max(best, run.length);
    }
  }
  return best;
}

/** The job, diploma or entry that a text names by what it is or where it was. */
function itemNamed(cv: Cv, text: string): string | null {
  let best = { score: 0, path: null as string | null };
  for (const section of cv.sectionOrder) {
    if (section === "summary" || section === "skills") continue;
    for (const item of itemsOf(cv, section)) {
      const names = itemFields(section, item).filter(({ path }) => /\.(role|company|degree|school|name|issuer|title|subtitle)$/.test(path));
      const score = names.reduce((sum, field) => sum + said(field.text, text), 0);
      if (score > best.score) best = { score, path: itemPath(section, item.id) };
    }
  }
  return best.path;
}

/** A recommendation: by its quote, or by the job, field or section it names. */
export function spotOfTip(cv: Cv, { title, quote }: { title: string; quote: string }): Spot | null {
  const text = words(title);
  const item = itemNamed(cv, text);
  if (/\b(dates?|fechas?)\b/.test(text)) {
    // A date that is missing has no quote of its own, only one of something near it.
    const block = item ?? spotOfQuote(cv, quote)?.blocks[0];
    const dates = fieldsOf(cv).filter((field) => field.block === block && /\.(start|end|date)$/.test(field.path));
    const named = /\b(end|fin|final|termino|salida)\b/.test(text) ? ".end" : /\b(start|inicio|entrada)\b/.test(text) ? ".start" : null;
    const date = dates.find(({ path }) => named && path.endsWith(named)) ?? dates.find((field) => !field.text) ?? dates[0];
    if (date) return { blocks: [date.path], text: "" };
  }
  const quoted = spotOfQuote(cv, quote);
  if (quoted) return quoted;
  if (item) return { blocks: [item], text: "" };
  const place = contact.find(([, about]) => about.test(text))?.[0] ?? sectionAbout(cv, text);
  return place ? { blocks: [place], text: "" } : null;
}

/** What an ad asks for: the words that prove it, or the section where it would go. */
export function spotOfRequirement(cv: Cv, { what, status, quote }: Match["requirements"][number]): Spot | null {
  const quoted = spotOfQuote(cv, quote);
  if (quoted || status === "have") return quoted;
  const place = sectionAbout(cv, words(what));
  const nearest = [place === "summary" ? null : place, "skills" as const, "experience" as const].find((section) => section && shows(cv, section));
  return nearest ? { blocks: [nearest], text: "" } : null;
}
