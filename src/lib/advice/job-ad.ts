import { plain } from "../text";

const SIGNALS = [
  /requisitos|requirements|qualifications|profil recherche|competences requises|anforderungen|dein profil|ihr profil|requisiti/,
  /ofrecemos|we offer|prestaciones|benefits|sueldo|salary|salario|nous offrons|remuneration|avantages|wir bieten|gehalt|oferecemos|beneficios|offriamo|retribuzione/,
  /vacante|job (?:opening|description|post)|puesto a cubrir|hiring|offre d'emploi|poste a pourvoir|stellenanzeige|stellenangebot|\(m\/w\/d\)|vaga(?!\p{L})|offerta di lavoro|h\/f/u,
  /buscamos|solicitamos|estamos contratando|we are looking|we're looking|looking for a|nous recherchons|nous recrutons|wir suchen|suchen wir|estamos contratando|procuramos|cerchiamo|siamo alla ricerca/,
  /postula|envia tu (?:cv|curriculum)|apply (?:now|today|here)|interesados|postule|envoyez votre cv|candidature|bewirb dich|bewerbung|candidate-se|envie seu curriculo|candidati|invia il tuo cv/,
  /responsabilidades|responsibilities|funciones|what you'll do|missions|deine aufgaben|ihre aufgaben|aufgabengebiet|responsabilita|mansioni|atribuicoes/,
  /horario|zona de trabajo|full[- ]time|tiempo completo|on-?site|presencial|temps plein|cdi(?!\p{L})|vollzeit|teilzeit|tempo integral|clt(?!\p{L})|tempo pieno|a tempo indeterminato|orario/u,
  /experiencia (?:minima|de|en) \d|years of experience|anos de experiencia|ans d'experience|annees d'experience|jahre (?:berufs)?erfahrung|berufserfahrung|anos de experiencia|anni di esperienza/,
];

/** A job ad pasted in the box to write in. The page asks before treating it as one. */
export function looksLikeJobAd(text: string): boolean {
  if (text.length < 150) return false;
  const base = plain(text).replaceAll("’", "'");
  return SIGNALS.filter((signal) => signal.test(base)).length >= 3;
}
