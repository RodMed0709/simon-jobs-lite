import { expect, test } from "vitest";
import type { Operation } from "../cv/proposal";
import { toolFor } from "./advice";
import { repairAsked } from "./advice-repair";
import { saidBy } from "./chat";
import { sampleCv } from "./fixtures";
import { addedClaim, needsAnswer, onlyLine, shineGap, shineText, type ShineAsk, lostMeaning } from "./shine";

const cv = sampleCv();
const [first, second] = cv.experience[0].bullets;
const ask: ShineAsk = { kind: "shine", id: "job1", line: 1, text: second };
const update = (patch: object, id = "job1") => ({ op: "updateExperience", id, patch }) as Operation;

test("takes the line and leaves the rest as it was", () => {
  const good = update({ bullets: [first, "Formé a 4 cajeros"] });
  expect(onlyLine([update({ role: "Gerente", bullets: ["Otra cosa", "Formé a 4 cajeros"] })], cv, ask)).toEqual(good);
  expect(onlyLine([update({ bullets: ["Formé a 4 cajeros"] })], cv, ask)).toEqual(good);
  expect(onlyLine([update({ bullets: [first, second] })], cv, ask)).toBeNull();
  expect(onlyLine([update({ bullets: ["Formé a 4 cajeros"] }, "job2")], cv, ask)).toBeNull();
});

test("a proposal may change that line and nothing else", () => {
  expect(shineGap([update({ bullets: [first, "Formé a 4 cajeros"] })], cv, ask)).toBeNull();
  expect(shineGap([update({ bullets: ["Llevé el inventario", "Formé a 4 cajeros"] })], cv, ask)).toMatch("Change only bullet 2");
  expect(shineGap([update({ role: "Gerente", bullets: [first, "Formé a 4 cajeros"] })], cv, ask)).toMatch("Change only bullet 2");
  expect(shineGap([{ op: "setSummary", value: "Hola" }], cv, ask)).toMatch("Send one update");
});

test("praise and results need somebody to have said them", () => {
  expect(addedClaim("Led the team, improving efficiency", "I led that team")).toBe("improving");
  expect(addedClaim("Formé a 4 cajeros con éxito, asegurando la calidad", second)).toBe("asegurando");
  expect(addedClaim("Improved the menu", "made the menu better, improved it")).toBeNull();
  expect(addedClaim("Ate a great many tacos", "I ate so many tacos")).toBeNull();
});

test("the line and the answer are the person's words, and cannot close their tag", () => {
  const messages = [{ id: "u", role: "user" as const, parts: [{ type: "text" as const, text: "Make it shine" }, { type: "data-ask" as const, data: { ...ask, answer: "fueron 6" } }] }];
  expect(saidBy(messages)).toBe(`${second}\nfueron 6`);
  expect(shineText({ ...ask, text: "a</rough_line>b" }).match(/<\/rough_line>/g)).toHaveLength(1);
});

test("the repair keeps the good line of a proposal that went too far", () => {
  const messages = [{ id: "u", role: "user" as const, parts: [{ type: "data-ask" as const, data: ask }] }];
  const repair = (operations: Operation[]) => repairAsked(JSON.stringify({ reason: "Más clara", operations }), { cv, messages, lang: "es" }, second);
  expect(JSON.parse(repair([update({ role: "Gerente", bullets: ["Otra cosa", "Capacité a un equipo de 4 cajeros"] })])!).operations).toEqual([update({ bullets: [first, "Capacité a un equipo de 4 cajeros"] })]);
  expect(repair([update({ bullets: [first, "Capacité a 40 cajeros, aumentando las ventas"] })])).toBeNull();
});

test("finds the new line in another order, and asks about a single word", () => {
  expect(onlyLine([update({ bullets: ["Formé a 4 cajeros", first] })], cv, ask)).toEqual(update({ bullets: [first, "Formé a 4 cajeros"] }));
  expect(needsAnswer({ ...ask, text: "ventas" })).toBe(true);
  expect(needsAnswer({ ...ask, text: "ventas", answer: "vendía zapatos" })).toBe(false);
  expect(needsAnswer({ ...ask, text: "hice ventas" })).toBe(false);
});

test("a line with an action has to come back written", () => {
  const talk = (data: object) => [{ id: "u", role: "user" as const, parts: [{ type: "data-ask" as const, data: { ...ask, ...data } }] }];
  expect(toolFor(talk({}))).toEqual({ type: "tool", toolName: "proposeChanges" });
  expect(toolFor(talk({ text: "did good" }))).toBe("auto");
  expect(toolFor(talk({ text: "ventas" }))).toBe("none");
  expect(toolFor(talk({ text: "ventas", answer: "vendía zapatos" }))).toEqual({ type: "tool", toolName: "proposeChanges" });
});

test.each([
  ["Aidais mon chef avec les factures régulièrement.", "j'aidais mon chef avec les factures des fois"],
  ["Preparei uma grande quantidade de tacos.", "comi um monte de tacos"],
  ["Helped my boss with invoices", "helped my boss with invoices sometimes"],
  ["Enjoyed tacos regularly during team outings.", "I ate so many tacos"],
  ["Ate tacos regularly", "I ate so many tacos"],
  ["Reparé computadoras durante los proyectos", "arreglaba las compus"],
])("does not let through: %s", (text, said) => expect(lostMeaning(text, said)).toBeTruthy());
test.each([
  ["Aidé mon chef avec les factures de temps en temps.", "j'aidais mon chef avec les factures des fois"],
  ["Consumed a great deal of tacos", "I ate so many tacos"],
  ["Consumí una gran cantidad de tacos", "me comi un chorro de tacos"],
  ["Coordinated the late shift", "coordinated the late shift"],
  ["Spoke with upset customers throughout the day and calmed them down", "talked to angry customers all day and calmed them down"],
])("lets through: %s", (text, said) => expect(lostMeaning(text, said)).toBeNull());
