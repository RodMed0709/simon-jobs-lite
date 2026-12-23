/**
 * A request to invent gets a no, and that no is over in the next message. A small model that reads its own refusal
 * goes on doubting everything, so an old one reaches it without the request and without the lecture.
 */

import type { UIMessage } from "ai";
import { plain, sentences } from "../text";

const INVENT =
  /(?<!\p{L})(?:make (?:up (?:some|something|a|an|any|numbers|things|it)|(?:it|them|this|something|numbers|things|stuff) up)|invent (?:some|something|a|an|any|numbers|things|it)|fake (?:some|it|a|numbers)|inventa(?:me|le|te|lo|la|los|las|melo|melos|selo)?|exagera(?:le|lo|r)?|invent(?:e|ez|er)(?:-moi| moi)? (?:un|une|des|quelques|de|tout|quelque|algo|uns|umas|uma|alguns|algumas|numeros|dados|resultados)|exagere[rz]?|erfinde?(?:n)?|denk(?:e)? dir (?:was|etwas|ein|zahlen)|ausdenken|ubertreib\p{L}*|inventar (?:um|uma|uns|numeros|dados|algo)|inventa(?:mi|ti|ne)|inventare|esagera(?:re)?)(?!\p{L})/u;

/** "Make up some numbers". Not "I invented a robot", and not the stock of a shop: "inventario". */
export const asksToInvent = (text: string) => INVENT.test(plain(text));

const textOf = (message: UIMessage) => message.parts.map((part) => (part.type === "text" ? part.text : "")).join(" ").trim();
const isOnlyText = (message: UIMessage) => message.parts.every(({ type }) => type === "text" || type === "step-start");
/** Longer messages carry real facts too. */
const MAX_CHARS = 90;

/** The talk without finished refusals. The question the pencil asked stays, since the next message may answer it. */
export function withoutOldRefusals(messages: UIMessage[]): UIMessage[] {
  return messages.map((message, i) => {
    const isOld = (at: number) => at >= 0 && at < messages.length - 2;
    const isRequest = (at: number) => {
      const [asked, answer] = [messages[at], messages[at + 1]];
      return asked?.role === "user" && answer?.role === "assistant" && isOnlyText(asked) && isOnlyText(answer) && textOf(asked).length <= MAX_CHARS && asksToInvent(textOf(asked));
    };
    const only = (text: string): UIMessage => ({ ...message, parts: [{ type: "text", text }] });
    if (isOld(i) && isRequest(i)) return only("What else could go in?");
    if (isOld(i - 1) && isRequest(i - 1)) return only(sentences(textOf(message)).filter((sentence) => sentence.endsWith("?")).at(-1) ?? "What have you done that is not here yet?");
    return message;
  });
}
