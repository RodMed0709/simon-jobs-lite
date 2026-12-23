import { expect, it } from "vitest";
import { emptyCv } from "../cv/schema";
import { jobLeftOpen, overwritesJob } from "./promotion";

const job = { id: "e", role: "Subgerenta", company: "Luna", location: "", start: "Mar 2026", end: "Actual", bullets: [] };

it("does not let a promotion erase the earlier job", () => {
  expect(overwritesJob(job, { role: "Gerenta", start: "Nov 2026" }, "")).toBe(true);
  expect(overwritesJob(job, { role: "Gerenta" }, "me ascendieron a gerenta")).toBe(true);
});
it("lets the person correct a title or a date", () => {
  expect(overwritesJob(job, { role: "Subgerente de turno" }, "corrige mi título")).toBe(false);
  expect(overwritesJob(job, { end: "Nov 2026" }, "me ascendieron")).toBe(false);
});
it("notices the earlier job that was left open", () => {
  const cv = { ...emptyCv("es"), experience: [job] };
  const add = { op: "addExperience" as const, item: { role: "Gerenta", company: "Luna", location: "", start: "Nov 2026", end: "Actual", bullets: [] } };
  expect(jobLeftOpen([add], cv, "me ascendieron")).toEqual({ id: "e", end: "Nov 2026" });
  expect(jobLeftOpen([add, { op: "updateExperience", id: "e", patch: { end: "Nov 2026" } }], cv, "me ascendieron")).toBeNull();
  expect(jobLeftOpen([add], cv, "también tengo otro trabajo ahí")).toBeNull();
});
