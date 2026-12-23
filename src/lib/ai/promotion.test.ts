import { expect, it } from "vitest";
import { overwritesJob } from "./promotion";

const job = { id: "e", role: "Subgerenta", company: "Luna", location: "", start: "Mar 2026", end: "Actual", bullets: [] };

it("does not let a promotion erase the earlier job", () => {
  expect(overwritesJob(job, { role: "Gerenta", start: "Nov 2026" }, "")).toBe(true);
  expect(overwritesJob(job, { role: "Gerenta" }, "me ascendieron a gerenta")).toBe(true);
});
it("lets the person correct a title or a date", () => {
  expect(overwritesJob(job, { role: "Subgerente de turno" }, "corrige mi título")).toBe(false);
  expect(overwritesJob(job, { end: "Nov 2026" }, "me ascendieron")).toBe(false);
});
