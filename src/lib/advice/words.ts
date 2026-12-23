/** Words that come from outside the person: from a job ad, or from ideas of the pencil. */

import { plain } from "../text";
import { guessLang } from "../verify/text";

const TOKEN = /[\p{L}\p{N}][\p{L}\p{N}+#]*/gu;
const isCode = (token: string) => /\d/.test(token) || (token.match(/\p{Lu}/gu) ?? []).length > 1;

/** Tools that a German text names with one capital, like any other noun of its own. */
const KNOWN_TOOLS = /^(?:Excel|Word|Access|Outlook|Powerpoint|Teams|Office|Windows|Linux|Python|Java|Javascript|Typescript|React|Angular|Docker|Kubernetes|Jira|Confluence|Salesforce|Hubspot|Shopify|Wordpress|Photoshop|Illustrator|Indesign|Figma|Tableau|Navision|Dynamics|Datev|Lexware|Azure|Google|Amazon|Microsoft|Oracle|Scrum|Kanban|Git|Matlab|Stata)$/i;

/** The words of a German text that are a tool, a code or a figure for sure. */
export const toolsIn = (text: string) => [...text.matchAll(TOKEN)].map(([token]) => token).filter((token) => isCode(token) || KNOWN_TOOLS.test(token));

/**
 * Tools, certifications and figures: words with digits or several capitals, or a capital in the middle of a sentence.
 * German gives a capital to every noun, so there a capital proves nothing and only codes and known tools are left.
 */
export function concreteWords(text: string): string[] {
  if (guessLang(text) === "de") return toolsIn(text);
  return capitalWords(text);
}

/** The names of a text. In German, every noun: a name can't be told from the rest. */
function capitalWords(text: string): string[] {
  return [...text.matchAll(TOKEN)]
    .filter(({ 0: token, index }, i) => isCode(token) || (i > 0 && /^\p{Lu}/u.test(token) && token.length > 1 && !/(?:^|[.:!?•\n"“¿¡*-])\s*$/u.test(text.slice(0, index))))
    .map(([token]) => token);
}

const stem = (word: string) => (word.length > 5 && !/\d/.test(word) ? plain(word).slice(0, 5) : plain(word));
/** "M.Sc." is also "MSc". */
const undotted = (text: string) => text.replace(/(?<=(?<!\p{L})\p{L}{1,3})\.(?=\p{L})/gu, "");
const stems = (text: string) => new Set([...`${text}\n${undotted(text)}`.matchAll(TOKEN)].flatMap(([token]) => [stem(token), plain(token)]));

/** The first of these words that the known text never uses. */
export function missingWord(words: string[], known: string): string | null {
  const have = stems(known);
  return words.find((word) => !have.has(stem(word))) ?? null;
}

/**
 * The first name of `before` that `after` lost. In German any noun counts, and it is kept if it is part of another:
 * "Kunden" is still in "Kundenservice". A reworded noun gets the old text back, which is the safe side.
 */
export function missingName(before: string, after: string): string | null {
  if (guessLang(before) !== "de") return missingWord(concreteWords(before), after);
  const known = plain(after);
  return capitalWords(before).find((word) => !known.includes(stem(word))) ?? null;
}

/** Everyday words of any CV. Reading them in an ad and using them says nothing new about the person. */
const EVERYDAY = stems(
  `experiencia experience trabajo trabajar work working worked worker laboral empleo job jobs puesto cliente clientes customer customers client clients
   servicio service equipo team empresa company area areas tareas tasks actividades activities diario diaria diarias daily tiempo time
   persona personas people personal staff atencion atender atiendo attention serve serving helping help ayuda apoyo support lugar ambiente environment
   para como cuando donde desde hasta entre sobre tambien ademas with from into that this their your when where while also across through
   tienda store negocio business oficina office buena bueno buenas good great strong solida solido amplia profesional professional
   manejo manejar maneje realizar realizo realice hacer hago mantener mantengo maintain keep keeping kept usar uso using used dentro within segun
   años anos years year meses months turno turnos shift shifts semana week enfocado enfocada focused orientado capaz able dedicado dedicada
   travail experience client clients clientele equipe entreprise taches quotidien temps personnes accueil aide avec pour dans chez magasin boutique bureau professionnel annees semaine poste utiliser
   arbeit arbeiten erfahrung kunden team firma unternehmen aufgaben taglich zeit personen hilfe unterstutzung fur eine einen einer nach uber sowie laden geschaft buro beruflich jahre woche schicht nutzen
   trabalho experiencia empresa tarefas diario tempo pessoas atendimento ajuda apoio ambiente onde tambem loja escritorio profissional anos semana turno usar
   lavoro esperienza clienti squadra azienda attivita quotidiano tempo persone assistenza aiuto dove anche negozio ufficio professionale anni settimana turno usare`,
);

export type Outside = {
  text: string;
  /** Only its tools, certifications and figures are off limits, not every word. */
  concreteOnly?: boolean;
};

/**
 * The first word of `texts` that comes from outside: it is in the ad or the ideas, and neither in the CV nor in
 * what the person said. This is what keeps "SAP" out of a CV because an ad asks for it.
 */
export function borrowedWord(texts: string[], known: string, outside: Outside[]): string | null {
  if (outside.length === 0) return null;
  const have = stems(known);
  const concrete = new Set(outside.flatMap(({ text }) => concreteWords(text)).map(stem));
  const any = new Set(outside.filter((source) => !source.concreteOnly).flatMap(({ text }) => [...text.matchAll(TOKEN)].map(([token]) => stem(token))));
  for (const [token] of texts.flatMap((text) => [...text.matchAll(TOKEN)])) {
    const word = stem(token);
    if (have.has(word)) continue;
    // Two-letter words are too ambiguous unless the text writes them as a name: "TI", "QA".
    if (concrete.has(word) && (isCode(token) || token.length > 3) && !EVERYDAY.has(word)) return token;
    if (token.length > 3 && any.has(word) && !EVERYDAY.has(word)) return token;
  }
  return null;
}
