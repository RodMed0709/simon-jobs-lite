/** "Make it shine": one rough line of a job or an entry, written well. It may touch that line and nothing else. */

import type { Ask } from "../advice/schema";
import type { Operation } from "../cv/proposal";
import type { Cv, Lang } from "../cv/schema";
import { plain } from "../text";
import { addedTrade } from "./people";

export type ShineAsk = Extract<Ask, { kind: "shine" }>;

const place = (cv: Cv, id: string) => cv.experience.find((job) => job.id === id) ?? cv.custom.flatMap(({ entries }) => entries).find((entry) => entry.id === id);

const wordsIn = ({ text, answer }: ShineAsk) => (answer ? Infinity : (text.match(/[\p{L}\p{N}]+/gu) ?? []).length);

/** A single word, such as "sales", says nothing that was done: the pencil has to ask. */
export const needsAnswer = (ask: ShineAsk) => wordsIn(ask) < 2;

/** Three words or an answer are enough to write. Left to choose, the model asks whether an odd line belongs there. */
export const canBeWritten = (ask: ShineAsk) => wordsIn(ask) > 2;

/** What comes before the line in the talk. The ids are ours; the line and the answer are the person's words. */
export function shineText({ id, line, text, answer }: ShineAsk): string {
  const said = answer ? ` They answered your question about it: ${JSON.stringify(answer).replaceAll("<", "\\u003c")}` : "";
  return `<rough_line item="${id.replace(/[^\w-]/g, "")}" bullet="${line + 1}">${JSON.stringify(text).replaceAll("<", "\\u003c")}</rough_line>${said}`;
}

/** The new line on its own: the other bullets stay as the CV has them, whatever the model sent. Null when there is none. */
export function onlyLine(operations: Operation[], cv: Cv, { id, line }: ShineAsk): Operation | null {
  const before = place(cv, id)?.bullets;
  if (!before || before[line] === undefined) return null;
  for (const operation of operations) {
    if ((operation.op !== "updateExperience" && operation.op !== "updateEntry") || operation.id !== id) continue;
    const sent = operation.patch.bullets ?? [];
    // It sometimes sends them in another order, or only the new one.
    const fresh = sent.filter((bullet) => !before.includes(bullet));
    const written = fresh.length > 1 && sent.length === before.length ? sent[line] : fresh[0];
    if (!written?.trim() || written === before[line]) continue;
    const bullets = before.map((bullet, i) => (i === line ? written.trim() : bullet));
    return { op: operation.op, id, patch: { bullets } } as Operation;
  }
  return null;
}

/** Praise and results that a small model adds on its own. They are claims, so they need somebody to have made them. */
const CLAIMS =
  /\b(?:success\w*|exitos\w*|exceptional\w*|excepcional\w*|outstanding\w*|sobresalient\w*|efficien\w*|eficien\w*|effective\w*|eficaz\w*|efectiv\w*|improv\w*|mejor[aeo]\w*|increas\w*|aument\w*|increment\w*|reduc\w*|optimi\w*|ensur\w*|asegur\w*|garanti\w*|resulting|logrando|achiev\w*|exceed\w*|super(?:e|o|ando)\b|strategic\w*|estrategic\w*|cross-functional|multidisciplin\w*|stakeholders?|impact\w*|driv(?:e|ing)|drove|demonstrat\w*|demostr\w*|dedicat\w*|dedicacion|commit\w*|compromiso|passion\w*|pasion\w*|satisf\w*|resolv\w*|resolvi\w*|excellen\w*|excelen\w*|quality|calidad|consistent\w*|constante\w*|timely|on time|puntual\w*|reussi\w*|succes|exceptionnel\w*|efficac\w*|amelior\w*|augment\w*|redui\w*|garanti\w*|assur(?:e|er|ant)\b|depass\w*|qualite|passionne\w*|ponctuel\w*|erfolg\w*|hervorragend\w*|effizien\w*|effektiv\w*|verbesser\w*|steiger\w*|erhoh\w*|reduzier\w*|sichergestell\w*|gewahrleist\w*|strategisch\w*|engagiert\w*|leidenschaft\w*|qualitat|zuverlassig\w*|punktlich\w*|sucesso|melhor\w*|aumento\w*|garant\w*|otimiz\w*|eficac\w*|qualidade|alcanc\w*|dedicacao|paixao|pontual\w*|efficac\w*|miglior\w*|ridu[cr]\w*|ridott\w*|ottimizz\w*|garanti\w*|assicur\w*|eccellen\w*|qualita|raggiung\w*|passione|dedizione|puntuale)/g;

export function addedClaim(text: string, known: string): string | null {
  const have = plain(known);
  return (plain(text).match(CLAIMS) ?? []).find((word) => !have.includes(word.slice(0, 5))) ?? null;
}

/** Small models follow examples in the language they write in, and translate the ones in another. */
export const shineExamples: Record<Lang, string> = {
  en: "",
  es: "",
  fr: `"j'ai dormi comme un loir chaque week-end" is "Dormi profondément chaque week-end". "je conduisais ma tante de temps en temps" is "Conduit ma tante à ses rendez-vous de temps en temps".`,
  de: `"hab jedes wochenende wie ein stein geschlafen" is "Jedes Wochenende tief und fest geschlafen". "hab meine tante ab und zu gefahren" is "Meine Tante gelegentlich gefahren".`,
  pt: `"dormi feito pedra todo fim de semana" is "Dormi profundamente todos os fins de semana". "levava minha tia pros lugares de vez em quando" is "Levei minha tia a seus compromissos de vez em quando".`,
  it: `"dormivo come un sasso ogni weekend" is "Ho dormito profondamente ogni fine settimana". "portavo mia zia in giro ogni tanto" is "Ho accompagnato mia zia di tanto in tanto".`,
};

const SOMETIMES = /\b(?:sometimes|occasional\w*|now and then|from time to time|at times|a veces|en ocasiones|ocasional\w*|de vez en cuando|parfois|des fois|de temps en temps|occasionnel\w*|a l'occasion|quelquefois|manchmal|gelegentlich\w*|ab und zu|hin und wieder|as vezes|de vez em quando|a volte|ogni tanto|di tanto in tanto|qualche volta|talvolta|occasionalmente|saltuari\w*)\b/;

/** Eating is the slip we have seen: "I ate tacos" came back as "I made tacos". */
const ATE = /\b(?:ate|eat\w*|consum\w*|devour\w*|enjoy\w*|savou?r\w*|sampl\w*|tast\w*|com[ei]\w*|degust\w*|prob[eo]\w*|disfrut\w*|sabore\w*|mang\w*|gegessen|ass|verzehr\w*|gekostet|genoss\w*|assaggi\w*|gustat\w*)\b/;

/** Words that open a place, a time or a purpose, which the model likes to make up: "during team outings". */
const CIRCUMSTANCE = /\b(?:during|while|as part of|in order to|across|amid|alongside|pendant|durant|lors d\w*|afin d\w*|dans le cadre|tout en|wahrend|im rahmen|damit|durante|mientras|como parte de|con el fin|para que|a fim de|enquanto|no ambito|nell'ambito|al fine|mentre)\b/;
const HAS_ONE = /\b(?:all|whole|every|when|with|while|during|throughout|tod[ao]s?|cada|cuando|con|mientras|durante|tou[ts]\w*|chaque|quand|avec|pendant|ganz\w*|jede\w*|wenn|mit|wahrend|quando|com|enquanto|tutt\w*|ogni|mentre)\b/;
const OFTEN = /\b(?:regular\w*|frequent\w*|frecuent\w*|constantly|routinely|daily|weekly|always|often|siempre|a menudo|a diario|regulier\w*|frequemment|souvent|toujours|quotidien\w*|regelmassig\w*|haufig\w*|taglich\w*|immer|stets|frequente\w*|sempre|diariamente|regolar\w*|spesso|quotidian\w*)\b/;
const HAS_OFTEN = new RegExp(`${OFTEN.source}|\\b(?:all|every|each|a lot|lots|tod[ao]s?|cada|mucho|seguido|tou[ts]\\w*|chaque|beaucoup|ganz\\w*|jede\\w*|viel|oft|muito|tutt\\w*|ogni|molto)\\b`);

/** What the person said and the new line lost or turned into something else. */
export function lostMeaning(text: string, said: string): string | null {
  const [now, before] = [plain(text), plain(said)];
  if (SOMETIMES.test(before) && !SOMETIMES.test(now)) return "It happened only sometimes, and the line has to say so with a word such as the person's.";
  if (ATE.test(before) && !ATE.test(now)) return "They ate it. Preparing or serving it is another action.";
  if (CIRCUMSTANCE.test(now) && !HAS_ONE.test(before)) return `Nobody said the part with "${now.match(CIRCUMSTANCE)![0]}": leave out where, when or what for.`;
  if (OFTEN.test(now) && !HAS_OFTEN.test(before)) return `Nobody said how often: leave out "${now.match(OFTEN)![0]}".`;
  return null;
}

/** What is wrong with the proposal for the line. */
export function shineGap(operations: Operation[], cv: Cv, ask: ShineAsk): string | null {
  const only = onlyLine(operations, cv, ask);
  if (!only) return `The line ${JSON.stringify(ask.text)} is missing or did not change. It is theirs and it stays, however odd: do not drop it, judge it or ask about it. Send one update of "${ask.id}" with all of its bullets, where bullet ${ask.line + 1} is that line in polished words.`;
  if (operations.length > 1 || JSON.stringify(operations[0]) !== JSON.stringify(only)) return `Change only bullet ${ask.line + 1}. Copy every other bullet exactly, and send no other field.`;
  const written = (only as { patch: { bullets: string[] } }).patch.bullets[ask.line];
  const lost = lostMeaning(written, `${ask.text}\n${ask.answer ?? ""}`);
  if (lost) return `${lost} Write the line again with the same action and the same frequency.`;
  const trade = addedTrade(written, `${ask.text}\n${ask.answer ?? ""}`);
  if (trade) return `Nobody said they were "${trade}". Say who they were with the person's word or a neutral one, such as team members.`;
  const claim = addedClaim(written, `${ask.text}\n${ask.answer ?? ""}`);
  return claim ? `Nobody said "${claim}". Write the line again without it, in polished words for each thing they did, all of them. Not a copy of their line.` : null;
}
