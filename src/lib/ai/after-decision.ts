/**
 * After the person decides, the page itself says what happened. The model reads a CV that already has the change, so
 * it tends to answer "that is already there": it is told what happened, and sentences like that are cut.
 */

import type { TextStreamPart, ToolSet } from "ai";
import { plain } from "../text";

const CONTRADICTS =
  /already (?:on|in|there|says|say|said|listed|included|shows|has|covered)|you already have (?:that|this|it)|(?:is|are|was|were|'s|'re) already|nothing (?:has |was |to )?chang|no changes?|didn't change|not (?:been )?(?:added|saved|changed)|(?<!\p{L})ya (?:esta|estaba|estan|aparece|aparecia|venia|viene|lo tiene|lo tenia|la tiene|la tenia|dice|decia)(?!\p{L})|(?:nada|no hay nada) que cambiar|no (?:cambio|cambia|se cambio|hubo cambio)|sin cambios/u;

export const contradicts = (sentence: string) => CONTRADICTS.test(plain(sentence).replaceAll("’", "'"));

/** Leaves out the sentences that deny a change that did go in. */
export function keepsToFacts(text: string): string {
  return (text.match(/[^.!?…]+(?:[.!?…]+["”»)]*\s*|$)|[.!?…]+\s*/gu) ?? []).filter((sentence) => !contradicts(sentence)).join("");
}

/** The same for a stream: text waits until its sentence ends. */
export function factsOnly<TOOLS extends ToolSet>() {
  return () => {
    const waiting = new Map<string, string>();
    return new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
      transform(part, controller) {
        if (part.type !== "text-delta" && part.type !== "text-end") return controller.enqueue(part);
        const text = (waiting.get(part.id) ?? "") + (part.type === "text-delta" ? part.text : "");
        const cut = part.type === "text-end" ? text.length : text.search(/(?<=[.!?…]["”»)]*\s)\S[^.!?…]*$/u);
        const [done, rest] = cut < 0 ? ["", text] : [text.slice(0, cut), text.slice(cut)];
        waiting.set(part.id, rest);
        const kept = keepsToFacts(done);
        if (kept) controller.enqueue({ ...(part.type === "text-delta" ? part : { type: "text-delta", id: part.id }), text: kept } as TextStreamPart<TOOLS>);
        if (part.type === "text-end") controller.enqueue(part);
      },
    });
  };
}
