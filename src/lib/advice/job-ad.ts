import { plain } from "../text";

const SIGNALS = [
  /requisitos|requirements|qualifications/,
  /ofrecemos|we offer|prestaciones|benefits|sueldo|salary|salario/,
  /vacante|job (?:opening|description|post)|puesto a cubrir|hiring/,
  /buscamos|solicitamos|estamos contratando|we are looking|we're looking|looking for a/,
  /postula|envia tu (?:cv|curriculum)|apply (?:now|today|here)|interesados/,
  /responsabilidades|responsibilities|funciones|what you'll do/,
  /horario|zona de trabajo|full[- ]time|tiempo completo|on-?site|presencial/,
  /experiencia (?:minima|de|en) \d|years of experience|anos de experiencia/,
];

/** A job ad pasted in the box to write in. The page asks before treating it as one. */
export function looksLikeJobAd(text: string): boolean {
  if (text.length < 150) return false;
  const base = plain(text).replaceAll("’", "'");
  return SIGNALS.filter((signal) => signal.test(base)).length >= 3;
}
