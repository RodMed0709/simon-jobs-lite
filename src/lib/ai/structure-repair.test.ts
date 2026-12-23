import { expect, it } from "vitest";
import { applyOperations } from "../cv/operations";
import type { Operation } from "../cv/proposal";
import { sampleCv } from "./fixtures";
import { repairProposal } from "./proposal-repair";
import { proposalGap } from "./proposal-rules";

const cv = sampleCv();
const [job] = cv.experience;
const blank = { subtitle: "", location: "", start: "", end: "", bullets: [] };
function repaired(...operations: unknown[]): Operation[] {
  return JSON.parse(repairProposal(JSON.stringify({ reason: "a", operations }), cv, "")!).operations;
}

it("turns deleting and writing again into a move that keeps every word", () => {
  const long = [{ op: "removeItem", section: "experience", id: job.id }, { op: "addSection", title: "Proyectos", entries: [{ ...blank, title: "supervisora", bullets: ["Otra cosa"] }] }];
  expect(proposalGap({ reason: "", operations: long as never }, cv, "")).toMatch("moveItem");
  const operations = repaired(...long);
  expect(operations.map((op) => op.op)).toEqual(["addSection", "moveItem"]);
  expect(applyOperations(cv, operations).custom[0].entries).toMatchObject([{ id: job.id, title: job.role, subtitle: job.company, bullets: job.bullets }]);
  expect(proposalGap({ reason: "", operations }, cv, "")).toBeNull();
});

it("drops a place said twice and steps that change nothing", () => {
  expect(repaired({ op: "addSection", title: "Premios", position: "after", after: "experience" })).toMatchObject([{ op: "addSection", after: "experience" }]);
  expect(repaired({ op: "hideSection", section: "skills" }, { op: "hideSection", section: "skills" })).toHaveLength(1);
});

it("keeps last what was asked to go last, whatever is added after it", () => {
  const steps = [{ op: "addSection", title: "Publicaciones", entries: [], position: "last" }, { op: "addSection", title: "Intereses", entries: [], after: "Publicaciones" }];
  expect(proposalGap({ reason: "", operations: steps as never }, cv, "")).toMatch("last");
  const after = applyOperations(cv, repaired(...steps));
  expect(after.custom.map(({ id }) => `custom.${id}`).reverse()).toEqual(after.sectionOrder.slice(-2));
  expect(after.custom[0].title).toBe("Publicaciones");
});

it("lets a line leave one place when it is written, word for word, in another", () => {
  const cut = { op: "updateExperience", id: job.id, patch: { bullets: job.bullets.slice(1) } };
  const gap = (...operations: unknown[]) => proposalGap({ reason: "", operations: operations as never }, cv, "pásalo a proyectos");
  expect(gap(cut)).toMatch("would erase");
  expect(gap(cut, { op: "addSection", title: "Proyectos", entries: [{ ...blank, title: "", bullets: [job.bullets[0]] }] })).toBeNull();
});
