import { beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../../i18n/en";
import { es } from "../../i18n/es";
import { emptyCv } from "../cv/schema";
import { examplesFor } from "./examples";
import { sampleDoc } from "./sample";

const sample = () => structuredClone(sampleDoc("en").cv);

describe("examplesFor", () => {
  it("fits what the sample lacks", () => {
    expect(examplesFor(sample(), en.ideas)).toEqual([
      en.ideas.phone, en.ideas.another("Taller Pixel"), en.ideas.shorter, en.ideas.skillsUp, en.ideas.projects,
    ]);
  });

  it("stops asking for what is already there", () => {
    const cv = sample();
    cv.person.phone = "555";
    cv.sectionOrder = ["summary", "experience", "skills", "education", "languages"];
    const ideas = examplesFor(cv, es.ideas);
    expect(ideas).not.toContain(es.ideas.phone);
    expect(ideas).not.toContain(es.ideas.skillsUp);
  });

  it("asks first about the job with nothing under it, and skips names that do not fit", () => {
    const cv = sample();
    cv.experience[0].bullets = [];
    expect(examplesFor(cv, en.ideas)).toContain(en.ideas.achievements("Papalote Labs"));
    cv.experience.forEach((job) => (job.company = "x".repeat(60)));
    expect(examplesFor(cv, en.ideas).join()).not.toContain("xxx");
  });

  it("does not offer to move a hidden section", () => {
    const cv = sample();
    cv.sectionOrder = ["summary", "experience", "skills"];
    expect(examplesFor(cv, en.ideas)).not.toContain(en.ideas.skillsUp);
  });

  it("starts from the beginning with an empty resume", () => {
    expect(examplesFor(emptyCv("en"), en.ideas)).toEqual([en.ideas.lastJob, en.ideas.studies]);
  });
});

describe("shortcuts", () => {
  const saved = new Map<string, string>();
  beforeEach(() => {
    saved.clear();
    vi.resetModules();
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) } });
  });

  it("remembers the choice, and has none until there is one", async () => {
    const first = (await import("./shortcuts")).shortcuts;
    expect(first.get()).toBeNull();
    first.set(false);
    vi.resetModules();
    expect((await import("./shortcuts")).shortcuts.get()).toBe(false);
  });
});
