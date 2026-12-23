import { describe, expect, it } from "vitest";
import { parseChatRequest } from "../ai/chat-request";
import { emptyCv } from "../cv/schema";
import { dropBroken, failureOf, isEmptyAnswer, outgoing, rewind, shouldContinue, type ChatMessage, type ChatPart } from "./chat";

const user = (text: string, id = text): ChatMessage => ({ id, role: "user", parts: [{ type: "text", text }] });
const bot = (...parts: ChatPart[]): ChatMessage => ({ id: "bot", role: "assistant", parts: [{ type: "step-start" }, ...parts] });
const text = (value: string): ChatPart => ({ type: "text", text: value });
const input = { reason: "r", operations: [{ op: "setSummary" as const, value: "v" }] };
const open = (id = "c1"): ChatPart => ({ type: "tool-proposeChanges", toolCallId: id, state: "input-available", input });
const decided = (id = "c1"): ChatPart => ({
  type: "tool-proposeChanges", toolCallId: id, state: "output-available", input, output: { decision: "accepted" },
});
const partial: ChatPart = { type: "tool-proposeChanges", toolCallId: "c2", state: "input-streaming", input: undefined };

describe("handing the turn back", () => {
  it("waits for every proposal", () => {
    expect(shouldContinue({ messages: [user("a"), bot(decided(), open("c2"))] })).toBe(false);
    expect(shouldContinue({ messages: [user("a"), bot(decided(), decided("c2"))] })).toBe(true);
  });

  it("does not repeat itself after the answer, a failed call or the sample", () => {
    const failed: ChatPart = { type: "tool-proposeChanges", toolCallId: "x", state: "output-error", input: undefined, errorText: "bad" };
    expect(shouldContinue({ messages: [bot(decided(), { type: "step-start" }, text("Listo"))] })).toBe(false);
    expect(shouldContinue({ messages: [bot(failed)] })).toBe(false);
    expect(shouldContinue({ messages: [bot(decided("sample-1"))] })).toBe(false);
  });
});

it("notices an answer with nothing to show", () => {
  const failed: ChatPart = { type: "tool-proposeChanges", toolCallId: "x", state: "output-error", input, errorText: "bad" };
  expect(isEmptyAnswer(bot(failed))).toBe(true);
  expect(isEmptyAnswer(bot(failed, open()))).toBe(false);
  expect(isEmptyAnswer(bot(failed, text("Hola")))).toBe(false);
  expect(shouldContinue({ messages: [bot(failed, decided())] })).toBe(true);
});

describe("after a cut connection", () => {
  it("drops half a proposal and keeps an open one", () => {
    expect(dropBroken([bot(partial)])).toEqual([]);
    expect(dropBroken([bot(text("a"), partial, open())])[0].parts).toHaveLength(3);
  });

  it("rewinds to the decision, never past it", () => {
    const messages = [user("a"), bot(decided(), { type: "step-start" }, text("Lis"))];
    expect(rewind(messages)[1].parts.at(-1)).toEqual(decided());
    expect(rewind([user("a"), bot(text("Lis"))])).toEqual([user("a")]);
  });
});

describe("what travels to the server", () => {
  const accepts = (messages: ChatMessage[]) =>
    parseChatRequest(JSON.parse(JSON.stringify({ messages: outgoing(messages), cv: emptyCv("es"), lang: "es" })));

  it("is accepted by the chat route, whatever state the talk is in", () => {
    accepts([user("a")]);
    accepts([user("a"), bot(text("b"), open()), user("c")]);
    accepts([user("a"), bot(text("b"), decided())]);
    accepts([user("a"), bot(text("b"), decided(), text("sobra"))]);
    accepts([user("a"), bot(text("b"), partial), user("c")]);
  });

  it("fits in the limits after a very long talk", () => {
    const long = Array.from({ length: 200 }, (_, i) => (i % 2 ? bot(text("y".repeat(900))) : user("x".repeat(900), `u${i}`)));
    accepts([...long, user("última")]);
    const steps = Array.from({ length: 80 }, (_, i): ChatPart[] => [{ type: "step-start" }, text("t"), decided(`c${i}`)]).flat();
    accepts([user("a"), bot(...steps)]);
  });
});

it.each([
  ['{"error":"limit_ip"}', "limit_ip"],
  ['{"error":"limit_global"}', "limit_global"],
  ["model_error", "model_error"],
  ["network error", "network"],
  ["<html>502</html>", "model_error"],
])("reads the failure in %s", (message, expected) => {
  expect(failureOf(new Error(message))).toBe(expected);
});

it("reads a failed fetch as a network problem", () => {
  expect(failureOf(new TypeError("Failed to fetch"))).toBe("network");
});
