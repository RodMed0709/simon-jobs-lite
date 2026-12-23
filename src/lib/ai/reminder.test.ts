import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { emptyCv } from "../cv/schema";
import { chatModelMessages, saidBy } from "./chat";

const user = (text: string): UIMessage => ({ id: text, role: "user", parts: [{ type: "text", text }] });
const undone = {
  id: "a",
  role: "assistant",
  parts: [
    {
      type: "tool-proposeChanges",
      toolCallId: "c1",
      state: "output-available",
      input: { reason: "Agrego tu ascenso", operations: [{ op: "setSummary", value: "Directora" }] },
      output: { decision: "undone" },
    },
  ],
} as UIMessage;

describe("the note next to the last message", () => {
  it("names the language and what was undone", async () => {
    const messages = [user("me ascendieron"), undone, user("también tomo fotos")];
    const sent = JSON.stringify((await chatModelMessages({ messages, cv: emptyCv("es"), lang: "en" })).at(-1));
    expect(sent).toContain("Answer in English");
    expect(sent).toContain("Agrego tu ascenso");
    expect(saidBy(messages)).not.toContain("app_note");
  });
  it("is not sent after taking a change back", async () => {
    const sent = JSON.stringify(await chatModelMessages({ messages: [user("hola"), undone], cv: emptyCv("es"), lang: "es" }));
    expect(sent).not.toContain("app_note");
  });
});
