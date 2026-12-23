import { describe, expect, it } from "vitest";
import type { Proposal } from "../cv/proposal";
import type { ChatMessage } from "./chat";
import { settle } from "./chat";
import { parseDoc } from "./doc";
import { receipt } from "./receipt";
import { sampleDoc } from "./sample";
import { whyStopped } from "./stopped";

const refused = (input: Proposal): ChatMessage => ({
  id: "a",
  role: "assistant",
  parts: [
    { type: "tool-proposeChanges", toolCallId: "bad", state: "output-error", input, errorText: "" },
    { type: "tool-proposeChanges", toolCallId: "good", state: "input-available", input },
  ],
});

describe("what the page stopped", () => {
  it.each(["es", "en"] as const)("tells the made-up figure of the sample in %s, also after a reload", (lang) => {
    const doc = parseDoc(JSON.stringify(sampleDoc(lang)))!;
    const message = doc.messages[1];
    const id = "sample-promotion";
    expect(whyStopped(message, id, doc.cv, doc.sources)).toMatchObject({ kind: "unsupported", value: "25%", line: expect.stringContaining("14") });
  });
  it("tells a verb that claims more", () => {
    const { cv, sources: all } = sampleDoc("en");
    const sources = { ...all, said: ["Make it sound better"] };
    const message = refused({ reason: "", operations: [{ op: "updateExperience", id: "sample-job-2", patch: { bullets: ["Led the team that closed the register every day and counted inventory every month."] } }] });
    expect(whyStopped(message, "good", cv, sources)).toMatchObject({ kind: "claim" });
  });
  it("keeps quiet about format, and when nothing was refused", () => {
    const { cv, sources, messages } = sampleDoc("en");
    const order = refused({ reason: "", operations: [{ op: "moveSection", section: "skills", position: "first" }] });
    expect(whyStopped(order, "good", cv, sources)).toBeNull();
    const clean = { ...messages[1], parts: messages[1].parts.slice(-1) };
    expect(whyStopped(clean, "sample-promotion", cv, sources)).toBeNull();
  });
});

describe("the receipt", () => {
  it("puts each accepted change next to the words it came from, without the undone ones", () => {
    const { messages } = sampleDoc("en");
    expect(receipt(messages, [])).toEqual([]);
    const accepted = settle(messages, "sample-promotion", "accepted");
    expect(receipt(accepted, [])).toEqual([{ change: expect.stringContaining("assistant manager"), from: expect.stringContaining("I got promoted") }]);
    expect(receipt(accepted, ["sample-promotion"])).toEqual([]);
  });
});
