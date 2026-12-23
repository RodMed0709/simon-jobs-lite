/** Where "Make it shine" is with a line, read from the talk, so the page can show it on the line itself. */

import type { Cv } from "../cv/schema";
import { applyOperations } from "../cv/operations";
import { isPending, isProposal, messageText, type ChatMessage } from "./chat";
import { getAt } from "./paths";

export type Shine = { /** The message that asked for it. */ ask: string; /** "experience.<id>.bullets.<n>" */ path: string; text: string } & (
  | { stage: "writing" }
  | { stage: "failed" }
  | { stage: "question"; question: string }
  | { stage: "ready"; call: string; written: string }
);

const listOf = (cv: Cv, id: string) => {
  if (cv.experience.some((job) => job.id === id)) return `experience.${id}.bullets`;
  const section = cv.custom.find(({ entries }) => entries.some((entry) => entry.id === id));
  return section ? `custom.${section.id}.entries.${id}.bullets` : null;
};

/** Null when there is nothing to show: it was decided, the talk went on, or the line is no longer what it was. */
export function shineOf(messages: ChatMessage[], cv: Cv, busy: boolean): Shine | null {
  const at = messages.findLastIndex((message) => message.role === "user");
  const message = messages[at];
  const ask = message?.parts.flatMap((part) => (part.type === "data-ask" && part.data.kind === "shine" ? [part.data] : []))[0];
  const list = ask && listOf(cv, ask.id);
  if (!ask || !list) return null;
  const path = `${list}.${ask.line}`;
  if (getAt(cv, path) !== ask.text) return null;

  const shine = { ask: message.id, path, text: ask.text };
  if (busy) return { ...shine, stage: "writing" };
  const answer = messages[at + 1];
  if (!answer) return { ...shine, stage: "failed" };
  const proposal = answer.parts.find(isPending);
  if (!proposal) {
    if (answer.parts.some((part) => isProposal(part) && part.state === "output-available")) return null;
    const question = messageText(answer);
    return question ? { ...shine, stage: "question", question } : { ...shine, stage: "failed" };
  }
  try {
    const next = applyOperations(cv, proposal.input.operations);
    const lines = getAt(next, list) as string[];
    const others = (getAt(cv, list) as string[]).every((line, i) => i === ask.line || line === lines[i]);
    // Something else changed since: the card in the talk shows all of it.
    return others && lines[ask.line] ? { ...shine, stage: "ready", call: proposal.toolCallId, written: lines[ask.line] } : null;
  } catch {
    return null;
  }
}
