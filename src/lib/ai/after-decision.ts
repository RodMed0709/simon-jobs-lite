/**
 * After the person decides, the page itself says what happened. The model reads a CV that already has the change, so
 * it tends to answer "that is already there": it is told what happened, and sentences like that are cut.
 */

import type { TextStreamPart, ToolSet } from "ai";
import type { Cv, Lang } from "../cv/schema";
import { plain, strings } from "../text";
import { withoutDashes } from "./dashes";
import { asksForPresent } from "./present";

const CONTRADICTS =
  /already (?:on|in|there|says|say|said|listed|included|shows|has|covered)|you already have (?:that|this|it)|(?:is|are|was|were|'s|'re) already|nothing (?:has |was |to )?chang|no changes?|didn't change|not (?:been )?(?:added|saved|changed)|(?<!\p{L})ya (?:esta|estaba|estan|aparece|aparecia|venia|viene|lo tiene|lo tenia|la tiene|la tenia|dice|decia)(?!\p{L})|(?:nada|no hay nada) que cambiar|no (?:cambio|cambia|se cambio|hubo cambio)|sin cambios/u;
const CONTRADICTS_MORE =
  /(?<!\p{L})(?:(?:est|sont|etait|figure|apparait|c'est|y est|as|a) deja|deja (?:dans|sur|la(?!\p{L})|present|indique|ajoute)|rien (?:a|n'a) chang|aucun changement|(?:steht|stehen|ist|sind|war|waren|hast du|gibt es) (?:\p{L}+ )?(?:schon|bereits)|(?:schon|bereits) (?:drin|da(?!\p{L})|enthalten|eingetragen|vorhanden)|nichts (?:zu )?(?:gea|a)nder|keine anderung|ja (?:esta|estava|estao|aparece|consta|tem|tinha|diz)|(?:nada|nenhuma) (?:mudou|a mudar|mudanca)|sem mudancas|(?:e|sono|era|c'e|hai|compare) gia|gia (?:presente|nel|sul|inserit|scritt)|(?:nulla|niente) (?:e cambiato|da cambiare)|nessun(?:a)? (?:cambiamento|modifica))/u;

export const contradicts = (sentence: string) => [CONTRADICTS, CONTRADICTS_MORE].some((denies) => denies.test(plain(sentence).replaceAll("’", "'")));

/** What to write instead of a sentence: itself, another one, or nothing. */
export type Edit = (sentence: string) => string;

const edited = (text: string, edit: Edit) => (text.match(/[^.!?…]+(?:[.!?…]+["”»)]*\s*|$)|[.!?…]+\s*/gu) ?? []).map(edit).join("");

const dropsDenials: Edit = (sentence) => (contradicts(sentence) ? "" : sentence);

/** Leaves out the sentences that deny a change that did go in. */
export const keepsToFacts = (text: string) => edited(text, dropsDenials);

const DENIES_LIFE =
  /(?:didn't|did not|never|hasn't|haven't|has not|have not)(?: actually| really)? happen|(?:isn't|aren't|wasn't|weren't|not) (?:real|true)(?!\p{L})|(?<!\p{L})(?:no|nunca) (?:te |han? |hayan? |haya )?(?:paso|pasaron|pasado|ocurrio|ocurrieron|ocurrido|sucedio|sucedieron|sucedido)(?!\p{L})|no (?:es|son|fue|fueron|sea|sean) (?:real|reales|verdad|ciert[oa]s?)(?!\p{L})/u;
const DENIES_LIFE_MORE =
  /(?<!\p{L})(?:(?:n'est|ne s'est|n'a|ne sont) (?:pas|jamais) (?:arrive|passe|vrai|reel|reels|vraie?s?|eu lieu)|(?:nicht|nie) (?:wirklich |tatsachlich )?(?:passiert|geschehen|wahr|echt|real|stattgefunden)|(?:nao|nunca) (?:aconteceu|aconteceram|e (?:real|verdade)|sao reais|ocorreu)|non (?:e|sono|si e) (?:mai )?(?:successo|accaduto|ver[oaie]|real[ei]))(?!\p{L})/u;

const ONLY_YOURS: Record<Lang, string> = {
  es: "Solo pongo lo que tú me cuentas.",
  en: "I only put in what you tell me.",
  fr: "Je ne mets que ce que tu me racontes.",
  de: "Ich schreibe nur hinein, was du mir erzählst.",
  pt: "Só coloco o que você me conta.",
  it: "Metto solo quello che mi racconti tu.",
};

/** The pencil cannot know what happened in somebody's life, so it never says that something did not. */
export const deniesLife = (sentence: string) => [DENIES_LIFE, DENIES_LIFE_MORE].some((denies) => denies.test(plain(sentence).replaceAll("’", "'")));

/** What every answer goes through. After a yes, a sentence that denies it or asks for what is there is left out. */
export function editsFor(cv: Cv, lang: Lang, afterAccept: boolean, known = strings(cv).join("\n")): Edit {
  return (sentence) => {
    if (deniesLife(sentence)) return `${ONLY_YOURS[lang]} `;
    return afterAccept && (contradicts(sentence) || asksForPresent(sentence, cv)) ? "" : withoutDashes(sentence, known);
  };
}

/** Edits a stream: text waits until its sentence ends. */
export function editText<TOOLS extends ToolSet>(edit: Edit) {
  return () => {
    const waiting = new Map<string, string>();
    return new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
      transform(part, controller) {
        if (part.type !== "text-delta" && part.type !== "text-end") return controller.enqueue(part);
        const text = (waiting.get(part.id) ?? "") + (part.type === "text-delta" ? part.text : "");
        const cut = part.type === "text-end" ? text.length : text.search(/(?<=[.!?…]["”»)]*\s)\S[^.!?…]*$/u);
        const [done, rest] = cut < 0 ? ["", text] : [text.slice(0, cut), text.slice(cut)];
        waiting.set(part.id, rest);
        const kept = edited(done, edit);
        if (kept) controller.enqueue({ ...(part.type === "text-delta" ? part : { type: "text-delta", id: part.id }), text: kept } as TextStreamPart<TOOLS>);
        if (part.type === "text-end") controller.enqueue(part);
      },
    });
  };
}
