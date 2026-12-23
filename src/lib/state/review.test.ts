import { describe, expect, test } from "vitest";
import type { Operation } from "../cv/proposal";
import { settle, visibleParts, type ChatMessage } from "./chat";
import { review } from "./review";
import { sampleDoc } from "./sample";
import { createStore } from "./store";

const { cv, sources, messages } = sampleDoc("es");
const job = cv.experience[0];
const update = (field: string, value: unknown) => [{ op: "updateExperience", id: job.id, patch: { [field]: value } }] as Operation[];

describe("review", () => {
  test("a proposal that changes nothing raises nothing, not even old doubts", () => {
    expect(review(cv, sources, update("role", job.role))).toEqual({ unsupported: [], lost: [], lines: [], skills: [], unmentioned: [] });
  });
  test("marks new facts nobody gave", () => {
    const found = review(cv, sources, update("bullets", [...job.bullets, "Reduje mermas 87%"]));
    expect(found.unsupported.map((flag) => flag.value).join()).toContain("87");
  });
  test("tells when a company or a line disappears", () => {
    expect(review(cv, sources, update("company", "")).lost).toContain(job.company);
    expect(review(cv, sources, update("bullets", job.bullets.slice(1))).lines).toEqual([job.bullets[0]]);
  });
});

test("only the good proposal stays after a refused one", () => {
  const good = messages.flatMap((m) => m.parts).findLast((part) => part.type === "tool-proposeChanges")!;
  const bad = { ...good, toolCallId: "bad", state: "output-error", errorText: "no" };
  const answer = (parts: unknown[]) => ({ id: "a", role: "assistant", parts }) as ChatMessage;
  const text = (value: string) => ({ type: "text", text: value });
  expect(visibleParts(answer([text("one"), bad, text("Let me fix that"), good]))).toEqual([good]);
  expect(visibleParts(answer([text("one"), bad, text("Let me")]), true)).toEqual([]);
  expect(visibleParts(answer([text("one"), bad, text("Since when?")]))).toEqual([text("Since when?")]);
  expect(visibleParts(answer([text("one"), good]))).toHaveLength(2);
  const closed = settle(messages, good.toolCallId, "rejected").flatMap((m) => m.parts).findLast((part) => part.type === "tool-proposeChanges");
  expect(closed).toMatchObject({ state: "output-available", output: { decision: "rejected" } });
});

test("moving and deleting by hand can be undone", () => {
  const store = createStore(() => null);
  store.open(sampleDoc("es"));
  const now = () => store.get().doc!.cv;
  const [first, second] = now().experience;
  expect(store.moveItem("experience", second.id, -1)).toBe(true);
  expect(now().experience[0].id).toBe(second.id);
  expect(store.moveItem("experience", second.id, -1)).toBe(false);
  store.moveLine(`experience.${first.id}.bullets.0`, 1);
  expect(now().experience[1].bullets.slice(0, 2)).toEqual([first.bullets[1], first.bullets[0]]);
  store.removeItem("experience", second.id);
  expect(store.get().removed).toBeTruthy();
  store.undo();
  expect(store.get().removed).toBeNull();
  expect(now().experience).toHaveLength(cv.experience.length);
});
