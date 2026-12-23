import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { asksToInvent, withoutOldRefusals } from "./invent-request";

const say = (role: "user" | "assistant", text: string, i: number): UIMessage => ({ id: String(i), role, parts: [{ type: "text", text }] });
const talk = (...texts: string[]) => texts.map((text, i) => say(i % 2 ? "assistant" : "user", text, i));
const read = (messages: UIMessage[]) => messages.map(({ parts }) => (parts[0] as { text: string }).text);

describe("requests to invent", () => {
  it.each(["Just make up some big numbers", "make something up", "Invéntame unos números", "Pon algo, inventa", "Exagérale tantito"])("%s", (text) => expect(asksToInvent(text)).toBe(true));
  it.each(["I invented a robot", "Inventé una salsa", "Llevo el inventario", "I did hair and make up for weddings", "Soy inventora"])("not %s", (text) => expect(asksToInvent(text)).toBe(false));

  it("forgets an old refusal and keeps its question", () =>
    expect(read(withoutOldRefusals(talk("Just make up some numbers", "I can't do that, it could cost you the job. How many clinics use it?", "Add that I trained a robot")))).toEqual([
      "What else could go in?", "How many clinics use it?", "Add that I trained a robot"]));
  it("leaves the request while it is the last message", () => {
    const messages = talk("Hi", "Hello. What do you do?", "make something up");
    expect(withoutOldRefusals(messages)).toEqual(messages);
  });
  it("leaves the rest of the talk", () => {
    const messages = talk("I cook", "Where?", "At home", "Since when?", "2020");
    expect(withoutOldRefusals(messages)).toEqual(messages);
  });
});
