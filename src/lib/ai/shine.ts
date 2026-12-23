/** "Make it shine": one rough line of a job or an entry, written well. It may touch that line and nothing else. */

import type { Ask } from "../advice/schema";
import type { Operation } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { plain } from "../text";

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

/** What is wrong with the proposal for the line. */
export function shineGap(operations: Operation[], cv: Cv, ask: ShineAsk): string | null {
  const only = onlyLine(operations, cv, ask);
  if (!only) return `The line ${JSON.stringify(ask.text)} is missing or did not change. It is theirs and it stays, however odd: do not drop it, judge it or ask about it. Send one update of "${ask.id}" with all of its bullets, where bullet ${ask.line + 1} is that line in polished words.`;
  if (operations.length > 1 || JSON.stringify(operations[0]) !== JSON.stringify(only)) return `Change only bullet ${ask.line + 1}. Copy every other bullet exactly, and send no other field.`;
  const written = (only as { patch: { bullets: string[] } }).patch.bullets[ask.line];
  const claim = addedClaim(written, `${ask.text}\n${ask.answer ?? ""}`);
  return claim ? `Nobody said "${claim}". Write the line again without it, in polished words for each thing they did, all of them. Not a copy of their line.` : null;
}
