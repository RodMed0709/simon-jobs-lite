import { describe, expect, it } from "vitest";
import type { Cv } from "../cv/schema";
import { changedTexts, newWords, type Marks } from "./marks";
import { getAt } from "./paths";
import { sampleDoc } from "./sample";

const cv = sampleDoc("en").cv;
const [job, other] = cv.experience;

/** The words under the marker, by path. */
const read = (after: Cv, marks: Marks) =>
  Object.fromEntries(Object.entries(marks).map(([path, ranges]) => {
    const value = getAt(after, path);
    const text = Array.isArray(value) ? value.join(", ") : String(value);
    return [path, ranges.map(([from, to]) => text.slice(from, to))];
  }));
const marked = (after: Cv, before = cv) => read(after, changedTexts(before, after));
const withJob = (patch: Partial<typeof job>): Cv => ({ ...cv, experience: [{ ...job, ...patch }, other] });

describe("the words that changed", () => {
  it("marks only them, also with double spaces and line breaks", () => {
    expect(newWords("I lead 3 people here", "I lead  8\npeople here")).toEqual([[8, 9]]);
  });
  it("marks a text that is all new as a whole", () => {
    expect(newWords("Old words", "Something else entirely")).toEqual([[0, 23]]);
    expect(newWords("Gone", "")).toEqual([]);
  });
  it("leaves the rest of the job alone", () => {
    const bullets = [job.bullets[0], "Cut API response time by 45% with a new cache.", job.bullets[2]];
    expect(marked(withJob({ end: "March 2026", bullets }))).toEqual({
      "experience.sample-job-1.end": ["March 2026"],
      "experience.sample-job-1.bullets.1": ["45%"],
    });
  });
  it("marks a line added in the middle, not the ones below it", () => {
    expect(marked(withJob({ bullets: [job.bullets[0], "Plan the releases.", ...job.bullets.slice(1)] }))).toEqual({ "experience.sample-job-1.bullets.1": ["Plan the releases."] });
  });
  it("marks one skill of a list, and none for a new order", () => {
    const skills = (items: string[]): Cv => ({ ...cv, skills: [cv.skills[0], { ...cv.skills[1], items }] });
    expect(marked(skills(["Docker", "Kubernetes", "Git"]))).toEqual({ "skills.sample-skill-2.items": ["Kubernetes"] });
    expect(marked(skills(["Git", "Docker"]))).toEqual({});
  });
  it("marks every text of a new job, and the name of one that only moved", () => {
    const added = marked({ ...cv, experience: [{ ...job, id: "new", bullets: ["Plan the releases."] }, job, other] });
    expect(Object.keys(added).every((path) => path.startsWith("experience.new."))).toBe(true);
    expect(added["experience.new.bullets.0"]).toEqual(["Plan the releases."]);
    expect(Object.keys(marked({ ...cv, experience: [other, job] }))).toHaveLength(1);
  });
  it("marks nothing when something was only taken away", () => {
    expect(marked({ ...cv, experience: [job] })).toEqual({});
    expect(marked(withJob({ bullets: job.bullets.slice(1) }))).toEqual({});
  });
});
