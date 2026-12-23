import { expect, test } from "vitest";
import { sampleCv } from "../ai/fixtures";
import type { ChatMessage } from "./chat";
import { shineOf } from "./shine";

const cv = sampleCv();
const [first, second] = cv.experience[0].bullets;
const asked: ChatMessage = { id: "u1", role: "user", parts: [{ type: "text", text: "Embellece" }, { type: "data-ask", data: { kind: "shine", id: "job1", line: 1, text: second } }] };
const says = (text: string): ChatMessage => ({ id: "a1", role: "assistant", parts: [{ type: "text", text }] });
const proposes = (bullets: string[], decided = false): ChatMessage => {
  const part = { type: "tool-proposeChanges" as const, toolCallId: "c1", input: { reason: "x", operations: [{ op: "updateExperience" as const, id: "job1", patch: { bullets } }] } };
  return { id: "a1", role: "assistant", parts: [decided ? { ...part, state: "output-available", output: { decision: "accepted" } } : { ...part, state: "input-available" }] };
};
const path = "experience.job1.bullets.1";

test("follows the line from the request to the decision", () => {
  expect(shineOf([], cv, false)).toBeNull();
  expect(shineOf([asked], cv, true)).toMatchObject({ stage: "writing", path });
  expect(shineOf([asked], cv, false)).toMatchObject({ stage: "failed" });
  expect(shineOf([asked, says("¿Qué hiciste?")], cv, false)).toMatchObject({ stage: "question", question: "¿Qué hiciste?" });
  expect(shineOf([asked, proposes([first, "Formé a 4 cajeros"])], cv, false)).toMatchObject({ stage: "ready", call: "c1", written: "Formé a 4 cajeros" });
  expect(shineOf([asked, proposes([first, "Formé a 4 cajeros"], true)], cv, false)).toBeNull();
});

test("lets go when the talk or the page moved on", () => {
  const other: ChatMessage = { id: "u2", role: "user", parts: [{ type: "text", text: "Otra cosa" }] };
  expect(shineOf([asked, says("¿Qué hiciste?"), other], cv, true)).toBeNull();
  const edited = { ...cv, experience: [{ ...cv.experience[0], bullets: [first, "Ya es otra"] }] };
  expect(shineOf([asked, proposes([first, "Formé a 4 cajeros"])], edited, false)).toBeNull();
  const grown = { ...cv, experience: [{ ...cv.experience[0], bullets: ["Editada", second] }] };
  expect(shineOf([asked, proposes([first, "Formé a 4 cajeros"])], grown, false)).toBeNull();
});
