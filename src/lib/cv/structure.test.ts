import { describe, expect, it } from "vitest";
import { strings } from "../text";
import { bulletDestinations, itemDestinations } from "./destinations";
import { applyOperations, OperationError } from "./operations";
import type { Operation } from "./proposal";
import { emptyCv, type Cv } from "./schema";
import { findSection, sectionTitle } from "./sections";

function sample(): Cv {
  return {
    ...emptyCv("en"),
    experience: [
      { id: "a", role: "Baker", company: "Lumbre", location: "Puebla", start: "2019", end: "2021", bullets: ["Baked bread", "Built the shop's site", "Baked bread"] },
      { id: "b", role: "Online menu", company: "", location: "", start: "2022", end: "2022", bullets: ["Took the photos"] },
    ],
    education: [{ id: "d", degree: "Pastry", school: "Loma", start: "2015", end: "2018", details: "Honors\nThesis on rye" }],
    certifications: [{ id: "c", name: "Food safety", issuer: "City", date: "2020" }],
    skills: [{ id: "s", label: "Kitchen", items: ["Bread", "Ovens"] }],
    languages: [{ id: "l", name: "Spanish", level: "Native" }],
    custom: [
      { id: "p", title: "Projects", entries: [{ id: "p1", title: "Oven app", subtitle: "", location: "", start: "", end: "2020", bullets: ["Wrote it"] }] },
    ],
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages", "custom.p"],
  };
}
const run = (...ops: unknown[]) => applyOperations(sample(), ops as Operation[]);
function failure(...ops: unknown[]): string {
  try {
    run(...ops);
  } catch (error) {
    if (error instanceof OperationError) return `${error.code}@${error.index}`;
    throw error;
  }
  return "none";
}
const words = (cv: Cv) => strings({ ...cv, sectionOrder: [] }).flatMap((text) => text.match(/[\p{L}\p{N}']+/gu) ?? []).sort();

describe("sections", () => {
  it("adds one with its entries where it was asked, with new ids", () => {
    const cv = run({ op: "addSection", title: "Volunteering", entries: [{ title: "Cook" }, { bullets: ["Sang"] }], after: "experience" });
    expect(cv.sectionOrder.slice(0, 3)).toEqual(["summary", "experience", "custom.sec-1"]);
    expect(cv.custom[1]).toMatchObject({ id: "sec-1", title: "Volunteering", entries: [{ id: "entry-1", title: "Cook", bullets: [] }, { id: "entry-2", title: "" }] });
  });

  it("refuses one that is already there, by any of its names", () => {
    expect(failure({ op: "addSection", title: "projects" })).toBe("already_exists@0");
    expect(failure({ op: "addSection", title: "Idiomas" })).toBe("already_exists@0");
  });

  it("renames any section, and gives a fixed one its usual title back", () => {
    const cv = run({ op: "renameSection", section: "experience", title: "Professional Experience" }, { op: "renameSection", section: "Projects", title: "Side work" });
    expect([sectionTitle(cv, "experience"), sectionTitle(cv, "custom.p")]).toEqual(["Professional Experience", "Side work"]);
    expect(sectionTitle({ ...cv, lang: "es" }, "education")).toBe("Educación");
    const back = applyOperations(cv, [{ op: "renameSection", section: "Professional Experience", title: "" }]);
    expect(back.headings).toEqual({});
  });

  it("moves them beside another, to an end or one place", () => {
    expect(run({ op: "moveSection", section: "skills", before: "experience" }).sectionOrder.slice(0, 3)).toEqual(["summary", "skills", "experience"]);
    expect(run({ op: "moveSection", section: "Projects", position: "first" }).sectionOrder[0]).toBe("custom.p");
    expect(run({ op: "moveSection", section: "summary", position: "last" }).sectionOrder.at(-1)).toBe("summary");
    expect(run({ op: "moveSection", section: "education", position: "one_up" }).sectionOrder.slice(0, 3)).toEqual(["summary", "education", "experience"]);
    expect(run({ op: "moveSection", section: "summary", position: "one_up" }).sectionOrder).toEqual(sample().sectionOrder);
    expect(run({ op: "swapSections", section: "education", with: "skills" }).sectionOrder.slice(1, 5)).toEqual(["experience", "skills", "certifications", "education"]);
    expect(failure({ op: "moveSection", section: "skills", before: "Nowhere" })).toBe("not_found@0");
  });

  it("hides and shows without erasing", () => {
    const hidden = run({ op: "hideSection", section: "languages" }, { op: "hideSection", section: "Projects" });
    expect(hidden.sectionOrder).toHaveLength(5);
    expect([hidden.languages, hidden.custom]).toEqual([sample().languages, sample().custom]);
    expect(applyOperations(hidden, [{ op: "showSection", section: "languages", after: "summary" }]).sectionOrder[1]).toBe("languages");
  });

  it("removes only the person's own", () => {
    expect(run({ op: "removeSection", section: "Projects" })).toMatchObject({ custom: [], sectionOrder: expect.not.arrayContaining(["custom.p"]) });
    expect(failure({ op: "removeSection", section: "languages" })).toBe("does_not_fit@0");
  });

  it("applies several or none, and finds a section made in the same proposal by its title", () => {
    const ops = [
      { op: "addSection", title: "Awards" },
      { op: "addEntry", section: "Awards", item: { title: "Best bread" } },
      { op: "moveSection", section: "Awards", after: "experience" },
      { op: "hideSection", section: "languages" },
    ];
    expect(run(...ops).custom[1].entries[0].title).toBe("Best bread");
    expect(failure(...ops, { op: "removeEntry", id: "nope" })).toBe("not_found@4");
  });

  it("keeps the limits", () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ op: "addSection", title: `S${i}` }));
    expect(failure(...many)).toBe("invalid_result@7");
  });

  it("finds a section by key, id, title or usual name", () => {
    expect(["skills", "custom.p", "p", "PROJECTS", "experiencia", "Habilidades", "x"].map((name) => findSection(sample(), name))).toEqual([
      "skills", "custom.p", "custom.p", "custom.p", "experience", "skills", null,
    ]);
  });
});

describe("entries", () => {
  it("edits and removes one, leaving out nothing else", () => {
    expect(run({ op: "updateEntry", id: "p1", patch: { title: "Oven timer" } }).custom[0].entries[0]).toMatchObject({ title: "Oven timer", end: "2020", bullets: ["Wrote it"] });
    expect(run({ op: "removeEntry", id: "p1" }).custom[0].entries).toEqual([]);
    expect(failure({ op: "removeEntry", id: "a" })).toBe("not_found@0");
  });

  it("comes back to the page when something is put in a hidden section", () => {
    const cv = run({ op: "hideSection", section: "Projects" }, { op: "moveItem", id: "b", section: "Projects" });
    expect(cv.sectionOrder).toContain("custom.p");
    expect(run({ op: "hideSection", section: "languages" }, { op: "addLanguage", item: { name: "French", level: "" } }).sectionOrder).toContain("languages");
  });

  it.each(["a", "b", "d", "c", "s", "l"])("moves %s to Projects and back without losing a word", (id) => {
    const from = ({ a: "experience", b: "experience", d: "education", c: "certifications", s: "skills", l: "languages" } as Record<string, string>)[id];
    const there = run({ op: "moveItem", id, section: "Projects" });
    expect(words(there)).toEqual(words(sample()));
    expect(there.custom[0].entries.map((entry) => entry.id)).toEqual(["p1", id]);
    const back = applyOperations(there, [{ op: "moveItem", id, section: from, position: "first" }]);
    expect(words(back)).toEqual(words(sample()));
    expect(back[from as "skills"].find((item) => item.id === id)).toEqual(sample()[from as "skills"].find((item) => item.id === id));
  });

  it("refuses a place that would lose something", () => {
    expect(failure({ op: "moveItem", id: "a", section: "certifications" })).toBe("does_not_fit@0");
    expect(failure({ op: "moveItem", id: "a", section: "summary" })).toBe("does_not_fit@0");
    expect(itemDestinations(sample(), "a")).toEqual(["custom.p"]);
    expect(itemDestinations(sample(), "c")).toEqual(["experience", "education", "custom.p"]);
  });

  it("changes place inside its section", () => {
    expect(run({ op: "moveItem", id: "b", before: "a" }).experience.map((job) => job.id)).toEqual(["b", "a"]);
    expect(run({ op: "moveItem", id: "b", position: "one_up" }).experience.map((job) => job.id)).toEqual(["b", "a"]);
  });
});

describe("lines", () => {
  it("move to another item, or to a section as an entry", () => {
    const text = "Built the shop's site";
    const other = run({ op: "moveBullet", from: "a", text, to: "p1" });
    expect([other.experience[0].bullets, other.custom[0].entries[0].bullets]).toEqual([["Baked bread", "Baked bread"], ["Wrote it", text]]);
    expect(run({ op: "moveBullet", from: "a", text, to: "Projects" }).custom[0].entries[1]).toMatchObject({ id: "entry-1", bullets: [text] });
    expect(failure({ op: "moveBullet", from: "a", text, to: "d" })).toBe("does_not_fit@0");
    expect(failure({ op: "moveBullet", from: "a", text: "Never said", to: "p1" })).toBe("not_found@0");
    expect(bulletDestinations(sample(), "a").items.map((item) => item.id)).toEqual(["b", "p1"]);
  });

  it("keeps two lines that say the same", () => {
    expect(run({ op: "moveBullet", from: "a", text: "Baked bread", to: "a", position: "last" }).experience[0].bullets).toEqual(["Built the shop's site", "Baked bread", "Baked bread"]);
    expect(run({ op: "moveBullet", from: "a", text: "Baked bread", to: "b" }).experience[0].bullets).toEqual(["Built the shop's site", "Baked bread"]);
  });
});
