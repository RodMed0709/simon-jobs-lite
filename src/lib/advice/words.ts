/** Words that come from outside the person: from a job ad, or from ideas of the pencil. */

import { plain } from "../text";

const TOKEN = /[\p{L}\p{N}][\p{L}\p{N}+#]*/gu;
const isCode = (token: string) => /\d/.test(token) || (token.match(/\p{Lu}/gu) ?? []).length > 1;

/** Tools, certifications and figures: words with digits or several capitals, or a capital in the middle of a sentence. */
export function concreteWords(text: string): string[] {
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

/** Everyday words of any CV. Reading them in an ad and using them says nothing new about the person. */
const EVERYDAY = stems(
  `experiencia experience trabajo trabajar work working worked worker laboral empleo job jobs puesto cliente clientes customer customers client clients
   servicio service equipo team empresa company area areas tareas tasks actividades activities diario diaria diarias daily tiempo time
   persona personas people personal staff atencion atender atiendo attention serve serving helping help ayuda apoyo support lugar ambiente environment
   para como cuando donde desde hasta entre sobre tambien ademas with from into that this their your when where while also across through
   tienda store negocio business oficina office buena bueno buenas good great strong solida solido amplia profesional professional
   manejo manejar maneje realizar realizo realice hacer hago mantener mantengo maintain keep keeping kept usar uso using used dentro within segun
   años anos years year meses months turno turnos shift shifts semana week enfocado enfocada focused orientado capaz able dedicado dedicada`,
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
