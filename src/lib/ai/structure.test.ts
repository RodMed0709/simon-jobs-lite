import { describe, expect, it } from "vitest";
import type { Cv } from "../cv/schema";
import { answering, sampleCv } from "./fixtures";
import { toCv, type Extraction } from "./import";
import { proposalGap } from "./proposal-rules";
import { translateCv } from "./translate";

const withProjects = (): Cv => ({
  ...sampleCv(),
  headings: { experience: "Trayectoria" },
  custom: [{ id: "f2019a", title: "Proyectos", entries: [{ id: "e1", title: "Tienda en línea", subtitle: "Casa Sol", location: "", start: "ene 2021", end: "Actual", bullets: ["Ayudé con 30 pedidos"] }] }],
  sectionOrder: [...sampleCv().sectionOrder, "custom.f2019a"],
});

describe("structure rules", () => {
  const gap = (said: string, ...operations: unknown[]) => proposalGap({ reason: "", operations: operations as never }, withProjects(), said);

  it("lets good ones through, even when an id looks like a year", () => {
    expect(gap("", { op: "hideSection", section: "custom.f2019a" })).toBeNull();
    expect(gap("", { op: "addSection", title: "Premios", entries: [] }, { op: "moveSection", section: "Premios", after: "experience" })).toBeNull();
    expect(gap("", { op: "moveItem", id: "job1", section: "Proyectos" })).toBeNull();
  });

  it("explains what does not work", () => {
    expect(gap("", { op: "addSection", title: "Proyectos", entries: [] })).toMatch("already has");
    expect(gap("", { op: "moveSection", section: "Premios", position: "first" })).toMatch(/not in the CV.*custom\.f2019a/);
    expect(gap("", { op: "removeSection", section: "languages" })).toMatch("hideSection");
    expect(gap("", { op: "moveItem", id: "job1", section: "certifications" })).toMatch("no room");
    expect(gap("", { op: "showSection", section: "skills" })).toMatch("changes nothing");
    expect(gap("", { op: "setSectionOrder", order: ["summary", "skills"] })).toMatch('leaves out "experience"');
  });

  it("takes the same care with facts as in a job", () => {
    const add = (bullet: string) => ({ op: "addEntry", section: "Proyectos", item: { title: "App", subtitle: "", location: "", start: "", end: "", bullets: [bullet] } });
    expect(gap("ayudé en una app", add("Dirigí una app"))).toMatch("claims more");
    expect(gap("hice una app", add("Subí ventas 40%"))).toMatch("40%");
    expect(gap("cambia el título", { op: "updateEntry", id: "e1", patch: { bullets: [] } })).toMatch("would erase");
  });
});

describe("structure in a translation", () => {
  it("translates titles and lines, never the organization, and keeps a line whose facts changed", async () => {
    const texts = ["Store Supervisor", "Supervisor", "Helped with the inventory of 1,200 products", "Trained 4 cashiers", "Tools", "Excel", "Career", "Projects", "Online store", "Helped with 300 orders"];
    const answer = { items: texts.map((t, k) => ({ k, t })) };
    const model = answering(answer, answer, answer);
    const { cv, restored } = await translateCv(model, { cv: withProjects(), to: "en" });
    expect(cv.headings).toEqual({ experience: "Career" });
    expect(cv.custom[0]).toMatchObject({ title: "Projects", entries: [{ title: "Online store", subtitle: "Casa Sol", start: "Jan 2021", end: "Present", bullets: ["Ayudé con 30 pedidos"] }] });
    expect(restored).toBe(1);
    expect(JSON.stringify(model.doGenerateCalls)).not.toContain("Casa Sol");
  });
});

describe("structure in an import", () => {
  it("puts sections with their own heading in place, in the order of the file", () => {
    const entry = (title: string) => ({ title, subtitle: "", location: "", start: "2020", end: "2020", bullets: [" ", "Hice algo"] });
    const data: Extraction = {
      lang: "es", person: { name: "", headline: "", email: "", phone: "", location: "", links: [] }, summary: "", experience: [], education: [], certifications: [], skills: [], languages: [],
      custom: [{ title: "PROYECTOS", entries: [entry("App")] }, { title: "Voluntariado", entries: [{ ...entry("Cocina"), start: "2019", end: "" }] }, { title: "Vacía", entries: [] }],
      order: ["experience", "Proyectos", "education"],
    };
    const cv = toCv(data, "", "es");
    expect(cv.custom.map((section) => section.title)).toEqual(["Proyectos", "Voluntariado"]);
    expect(cv.custom[0].entries[0]).toMatchObject({ title: "App", start: "", end: "2020", bullets: ["Hice algo"] });
    expect(cv.custom[1].entries[0]).toMatchObject({ start: "", end: "2019" });
    const [projects, volunteering] = cv.custom.map((section) => `custom.${section.id}`);
    expect(cv.sectionOrder.slice(0, 5)).toEqual(["summary", "experience", projects, "education", volunteering]);
  });
});
