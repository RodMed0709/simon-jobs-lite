/** A suggestion to add what the CV already has. The CV decides, not the model's memory of it. */

import { listsPapers } from "../advice/papers";
import { isCurrent } from "../cv/place";
import type { Cv } from "../cv/schema";
import { plain } from "../text";

const ADD = "(?:add|adding|write|writing|include|including|put(?:ting)? in|missing|lacks?|need|have no|no|don't have|without|how about|what about|want|like|agreg\\p{L}*|anad\\p{L}*|escrib\\p{L}*|inclu\\p{L}*|pon\\p{L}*|falta\\p{L}*|no tienes|no hay|sin|que tal|quieres|gustaria|necesita\\p{L}*|" +
  "ajout\\p{L}*|manque\\p{L}*|sans|veux|hinzu\\p{L}*|erganz\\p{L}*|fehlt|fehlen|ohne|kein\\p{L}*|willst|mochtest|adicion\\p{L}*|acrescent\\p{L}*|coloc\\p{L}*|sem|quer|aggiung\\p{L}*|manca\\p{L}*|senza|vuoi|inserisc\\p{L}*|inseri\\p{L}*)";
const LINK = "(?:\\s+(?:a(?! tu)|an|the|your|any|some|in|is|me|short|brief|quick|good|professional|contact|un|una|unos|unas|el|la|los|las|tu|tus|algun|alguna|breve|buen|corto|corta|pequeno|profesional|de|contacto|start|end|and|y|or|o|fechas?|dates?|phone|number|e-?mail|address|telefono|numero|correo|" +
  "une|des|le|les|ton|ta|tes|du|court\\p{L}*|petit\\p{L}*|bref|et|ou|ein\\p{L}*|der|die|das|dein\\p{L}*|kurz\\p{L}*|und|oder|noch|um|uma|seu|sua|seus|suas|o|os|as|curto|e|il|lo|gli|tuo|tua|tuoi|tue|breve))*";
const ASK = "(?:what(?:'s| is| are) your|cual(?:es)? (?:es|son) tus?|me (?:das|pasas) tus?|can you (?:give|share|tell)(?: me)? your|quel(?:le)?s? (?:est|sont) (?:ton|ta|tes)|was (?:ist|sind) deine?|wie (?:ist|lautet) deine?|qual e (?:o |a )?(?:seu|sua)|quais sao (?:os |as )?(?:seus|suas)|qual e (?:il |la )?(?:tuo|tua)|quali sono (?:i |le )?(?:tuoi|tue))";
const asks = (thing: string) => new RegExp(`(?<!\\p{L})(?:${ADD}${LINK}\\s+(?:${thing})|${ASK}${LINK}\\s+(?:${thing}))(?!\\p{L})`, "u");

/** Asking when a job began or ended, or whether it goes on. */
const JOB_DATES = /(?<!\p{L})(?:(?:when|what|which)[^.?!]*you(?:'ve)? (?:start|began|begin|join|leave|left)|(?:start|end) dates?|still (?:there|working|at|in that)|(?:cuando|que (?:mes|ano|fecha))[^.?!]*(?:empezaste|empezo|entraste|iniciaste|saliste|dejaste)|fechas? de (?:inicio|fin|termino|salida|entrada)|(?:sigues|continuas) (?:ahi|alli|en|trabajando)|(?:ya )?(?:te fuiste|terminaste ahi)|(?:quand|quel mois|quelle annee|a quelle date)[^.?!]*(?:commence|quitte|arrive|parti)|(?:wann|seit wann|in welchem (?:monat|jahr))[^.?!]*(?:angefangen|begonnen|aufgehort|verlassen|gewechselt)|(?:quando|em que (?:mes|ano)|in che (?:mese|anno))[^.?!]*(?:comecou|entrou|saiu|deixou|iniziato|cominciato|lasciato|finito)|dates? de (?:debut|fin)|(?:start|end)datum|datas? de (?:inicio|saida|termino)|dat[ae] di (?:inizio|fine))/u;
const STUDY_DATES = /(?<!\p{L})(?:(?:when|what year)[^.?!]*(?:graduate|finish)|(?:cuando|que ano)[^.?!]*(?:te graduaste|terminaste)|(?:quand|quelle annee)[^.?!]*(?:diplome|fini tes etudes)|(?:wann|in welchem jahr)[^.?!]*(?:abschluss|studium)|(?:quando|em que ano|in che anno)[^.?!]*(?:se formou|formou|laureat|diplomat))/u;

const list = (heading: string) => `${heading} section|section (?:of|for|with) (?:your )?${heading}|seccion de (?:tus )?${heading}|(?:section|rubrique|secao|sezione)(?: (?:de|des|di|delle?|dei))?(?: (?:tes|seus|suas|tue|tuoi))? ${heading}|abschnitt ${heading}`;

function checks(cv: Cv): [has: boolean, asked: RegExp][] {
  const jobs = cv.experience;
  const titles = cv.custom.filter(({ entries }) => entries.length > 0).map(({ title }) => plain(title).replace(/[^\p{L}\p{N} ]/gu, "").trim());
  return [
    [cv.summary.trim() !== "", asks("summary|resume professionnel|profil|kurzprofil|zusammenfassung|resumo|profilo|sommario|resumen|perfil profesional|perfil(?= (?:al|arriba|corto|breve))")],
    [cv.person.phone.trim() !== "", asks("phone(?: number)?|telephone|numero de telephone|telefon(?:nummer)?|numero di telefono|telefono|numero de telefono")],
    [cv.person.email.trim() !== "", asks("e-?mail(?: address)?|correo(?: electronico)?|adresse e-?mail|e-?mail-adresse|indirizzo e-?mail")],
    [cv.education.length > 0, asks(list("(?:education|educacion|estudios|formation|etudes|ausbildung|studium|formacao|istruzione|formazione)"))],
    [cv.skills.length > 0, asks(list("(?:skills|habilidades|competences|kenntnisse|fahigkeiten|competenze)"))],
    [cv.languages.length > 0, asks(list("(?:languages?|idiomas|langues|sprachen|sprachkenntnisse|lingue)"))],
    [cv.certifications.length > 0, asks(list("(?:certifications?|certificaciones|certificados|certificats?|zertifikate|certificacoes|certificazioni)"))],
    [cv.custom.some((section) => listsPapers(section)), asks(list("(?:publications?|papers|publicaciones|veroffentlichungen|publicacoes|pubblicazioni)"))],
    ...titles.filter(Boolean).map((title): [boolean, RegExp] => [true, asks(list(title))]),
    [jobs.length > 0 && jobs.every(({ start, end }) => start.trim() && end.trim()), asks("dates|fechas(?: de (?:inicio|tus trabajos))?|daten|datum|datas|date")],
    [jobs.length > 0 && jobs.every(({ start, end }) => start.trim() && end.trim()), JOB_DATES],
    [cv.education.length > 0 && cv.education.every(({ end }) => end.trim()), STUDY_DATES],
  ];
}

/** True for "add a summary at the top" when there is one. "Add the 14 clinics to your summary" is another thing. */
export const asksForPresent = (sentence: string, cv: Cv): boolean => {
  const text = plain(sentence).replaceAll("’", "'");
  return checks(cv).some(([has, asked]) => has && asked.test(text));
};

/** What the CV has, for the note next to the person's decision. */
export function presentParts(cv: Cv): string {
  const { person } = cv;
  const parts: [string, boolean][] = [
    ["summary", cv.summary.trim() !== ""], ["phone", person.phone.trim() !== ""], ["email", person.email.trim() !== ""], ["location", person.location.trim() !== ""],
    ["job dates", cv.experience.length > 0 && cv.experience.every(({ start, end }) => start.trim() && end.trim())],
    ["education", cv.education.length > 0], ["certifications", cv.certifications.length > 0], ["skills", cv.skills.length > 0], ["languages", cv.languages.length > 0],
    ["sections of their own", cv.custom.some(({ entries }) => entries.length > 0)],
  ];
  const names = parts.filter(([, has]) => has).map(([name]) => name).join(", ");
  // "2+ years" next to a start date is clear to a recruiter, and the model kept asking about it.
  const counted = cv.experience.find((job) => job.start.trim() && isCurrent(job) && /\d/.test(job.end));
  return counted ? `${names} ("${counted.end}" as an end means that they still work there: do not ask about it)` : names;
}
