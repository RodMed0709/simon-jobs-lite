import { describe, expect, it } from "vitest";
import { applyOperations, diffCv, OperationError } from "./operations";
import type { Operation } from "./proposal";
import { cvSchema, emptyCv, type Cv } from "./schema";

const job = (role: string) => ({
  role,
  company: "Panadería Lumbre",
  location: "Puebla",
  start: "2019",
  end: "2021",
  bullets: ["Horneé pan", "Atendí clientes"],
});

function sample(): Cv {
  return {
    ...emptyCv("es"),
    person: { name: "Nadia Orozco", headline: "Panadera", email: "nadia@example.com", phone: "", location: "Puebla", links: [] },
    summary: "Panadera",
    experience: [
      { id: "a", ...job("Panadera") },
      { id: "b", ...job("Ayudante") },
    ],
    skills: [{ id: "s", label: "Cocina", items: ["Pan"] }],
  };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function failure(cv: Cv, ops: Operation[]): OperationError {
  try {
    applyOperations(cv, ops);
  } catch (error) {
    if (error instanceof OperationError) return error;
    throw error;
  }
  throw new Error("expected applyOperations to throw");
}

describe("applyOperations", () => {
  it("does not mutate the CV or the operations", () => {
    const cv = deepFreeze(sample());
    const ops = deepFreeze<Operation[]>([
      { op: "setPerson", patch: { links: ["example.com/nadia"] } },
      { op: "updateExperience", id: "a", patch: { role: "Jefa de panadería" } },
      { op: "addExperience", item: job("Cajera") },
      { op: "removeItem", section: "skills", id: "s" },
      { op: "setSectionOrder", order: ["experience"] },
    ]);
    const next = applyOperations(cv, ops);
    expect(cv).toEqual(sample());
    expect(next.experience.map((e) => e.role)).toEqual(["Cajera", "Jefa de panadería", "Ayudante"]);
    expect(next.experience[0].bullets).not.toBe((ops[2] as { item: { bullets: string[] } }).item.bullets);
    expect(next.sectionOrder).toEqual(["experience"]);
  });

  it("puts new experience and education on top, other sections at the end", () => {
    const next = applyOperations(sample(), [
      { op: "addExperience", item: job("Cajera") },
      { op: "addEducation", item: { degree: "Secundaria", school: "X", start: "", end: "", details: "" } },
      { op: "addEducation", item: { degree: "Preparatoria", school: "X", start: "", end: "", details: "" } },
      { op: "addSkillGroup", item: { label: "Otros", items: [] } },
    ]);
    expect(next.experience[0].role).toBe("Cajera");
    expect(next.education.map((e) => e.degree)).toEqual(["Preparatoria", "Secundaria"]);
    expect(next.skills.map((s) => s.label)).toEqual(["Cocina", "Otros"]);
  });

  it("honours index and clamps one past the end", () => {
    const next = applyOperations(sample(), [
      { op: "addExperience", item: job("Medio"), index: 1 },
      { op: "addExperience", item: job("Final"), index: 99 },
    ]);
    expect(next.experience.map((e) => e.role)).toEqual(["Panadera", "Medio", "Ayudante", "Final"]);
  });

  it("assigns unique ids, never reusing one removed in the same batch", () => {
    const first = applyOperations(sample(), [
      { op: "addExperience", item: job("1") },
      { op: "addExperience", item: job("2") },
      { op: "addLanguage", item: { name: "Inglés", level: "B1" } },
    ]);
    const ids = [...first.experience, ...first.languages, ...first.skills].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const removed = first.experience[0].id;
    const second = applyOperations(first, [
      { op: "removeItem", section: "experience", id: removed },
      { op: "addExperience", item: job("3") },
    ]);
    expect(second.experience[0].id).not.toBe(removed);
  });

  it("gives the same result twice, so a preview matches what is accepted", () => {
    const ops: Operation[] = [{ op: "addExperience", item: job("1") }];
    expect(applyOperations(sample(), ops)).toEqual(applyOperations(sample(), ops));
  });

  it("ignores undefined in a patch but lets an empty string clear a field", () => {
    const next = applyOperations(sample(), [
      { op: "updateExperience", id: "a", patch: { role: undefined, location: "" } },
      { op: "setPerson", patch: { name: undefined, email: "" } },
    ]);
    expect(next.experience[0]).toMatchObject({ role: "Panadera", location: "" });
    expect(next.person).toMatchObject({ name: "Nadia Orozco", email: "" });
  });

  it("never lets a patch change the id", () => {
    const patch = { id: "z", role: "Otra" } as { role: string };
    expect(applyOperations(sample(), [{ op: "updateExperience", id: "a", patch }]).experience[0].id).toBe("a");
  });

  it("reports the failing operation and applies nothing", () => {
    const cv = sample();
    const error = failure(cv, [
      { op: "setSummary", value: "Nuevo" },
      { op: "updateExperience", id: "nope", patch: { role: "X" } },
    ]);
    expect(error).toMatchObject({ code: "not_found", index: 1 });
    expect(cv).toEqual(sample());
    expect(failure(cv, [{ op: "removeItem", section: "education", id: "a" }])).toMatchObject({ code: "not_found", index: 0 });
  });

  it("rejects malformed operations and results over the limits", () => {
    expect(failure(sample(), [{ op: "nope" } as unknown as Operation])).toMatchObject({ code: "invalid_operation", index: 0 });
    const many = Array.from({ length: 12 }, (): Operation => ({ op: "addSkillGroup", item: { label: "x", items: [] } }));
    expect(failure(sample(), many)).toMatchObject({ code: "invalid_result", index: 11 });
    // Over the limit halfway, fine at the end.
    expect(applyOperations(sample(), [...many, { op: "removeItem", section: "skills", id: "s" }]).skills).toHaveLength(12);
  });

  it("drops repeated sections from the order", () => {
    const next = applyOperations(sample(), [{ op: "setSectionOrder", order: ["skills", "summary", "skills"] }]);
    expect(next.sectionOrder).toEqual(["skills", "summary"]);
    expect(cvSchema.safeParse(next).success).toBe(true);
  });
});

describe("diffCv", () => {
  it("is empty when nothing changed", () => {
    expect(diffCv(sample(), sample())).toEqual([]);
  });

  it("lists changed fields with path and label key", () => {
    const after = applyOperations(sample(), [
      { op: "setSummary", value: "Panadera de oficio" },
      { op: "updateExperience", id: "b", patch: { role: "Auxiliar" } },
    ]);
    expect(diffCv(sample(), after)).toEqual([
      { path: "summary", labelKey: "summary", before: "Panadera", after: "Panadera de oficio" },
      { path: "experience.b.role", labelKey: "experience.role", before: "Ayudante", after: "Auxiliar" },
    ]);
  });

  it("shows an inserted bullet as one change, not as every bullet moving", () => {
    const after = applyOperations(sample(), [
      { op: "updateExperience", id: "a", patch: { bullets: ["Abrí la tienda", "Horneé pan", "Atendí clientes"] } },
    ]);
    expect(diffCv(sample(), after)).toEqual([
      { path: "experience.a.bullets.0", labelKey: "experience.bullet", before: "", after: "Abrí la tienda" },
    ]);
  });

  it("pairs a rewritten bullet and shows a removed one", () => {
    const after = applyOperations(sample(), [{ op: "updateExperience", id: "a", patch: { bullets: ["Horneé 3 tipos de pan"] } }]);
    expect(diffCv(sample(), after)).toEqual([
      { path: "experience.a.bullets.0", labelKey: "experience.bullet", before: "Horneé pan", after: "Horneé 3 tipos de pan" },
      { path: "experience.a.bullets.1", labelKey: "experience.bullet", before: "Atendí clientes", after: "" },
    ]);
  });

  it("shows added and removed items whole, and order changes", () => {
    const after = applyOperations(sample(), [
      { op: "removeItem", section: "skills", id: "s" },
      { op: "addLanguage", item: { name: "Inglés", level: "B1" } },
      { op: "setSectionOrder", order: ["experience", "summary"] },
    ]);
    const changes = diffCv(sample(), after);
    expect(changes).toHaveLength(3);
    expect(changes[0]).toMatchObject({ path: "skills.s", labelKey: "skills.item", before: "Cocina\nPan", after: "" });
    expect(changes[1]).toMatchObject({ labelKey: "languages.item", before: "", after: "Inglés\nB1" });
    expect(changes[2]).toMatchObject({ path: "sectionOrder", labelKey: "sectionOrder", after: "experience, summary" });
  });

  it("reports items that only changed places", () => {
    const after = sample();
    after.experience.reverse();
    expect(diffCv(sample(), after)).toEqual([
      { path: "experience", labelKey: "experience.order", before: "Panadera, Ayudante", after: "Ayudante, Panadera" },
    ]);
  });
});
