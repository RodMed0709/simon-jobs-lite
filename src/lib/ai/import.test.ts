import { describe, expect, it } from "vitest";
import { answering } from "./fixtures";
import { fitBullets, importCv, toCv, type Extraction } from "./import";

describe("import", () => {
  const extraction: Extraction = {
    lang: "es",
    person: { name: "Laura Prueba", headline: "", email: "otra@example.com", phone: "55 0000 1234", location: "", links: [] },
    summary: "",
    experience: [{ role: "Cajera", company: "Tienda", location: "", start: "2020", end: "", bullets: ["Cobro", " "] }],
    education: [],
    certifications: [],
    skills: [],
    languages: [],
    custom: [],
    order: ["skills", "experience", "skills"],
  };
  const source = "Laura Prueba\n55 0000\n1234\nCajera, Tienda, 2020\n- Cobro";

  it("assigns ids, drops contact data that is not in the text and completes the order", () => {
    const cv = toCv(extraction, source, "en");
    expect(cv.lang).toBe("es");
    expect(cv.person).toMatchObject({ email: "", phone: "55 0000 1234" });
    expect(cv.experience[0]).toMatchObject({ id: expect.stringMatching(/^[\w-]{8}$/), end: "", bullets: ["Cobro"] });
    expect(cv.sectionOrder).toEqual(["summary", "skills", "experience", "education", "certifications", "languages"]);
  });

  it("fits long and numerous bullets without losing words", () => {
    const long = "palabra ".repeat(150).trim();
    expect(fitBullets([long]).join(" ")).toBe(long);
    const many = Array.from({ length: 25 }, (_, i) => `Tarea ${i}`);
    const fitted = fitBullets(many);
    expect(fitted).toHaveLength(20);
    expect(many.every((task) => fitted.join(" ").includes(task))).toBe(true);
  });

  it("returns the CV from the model's answer", async () => {
    const { cv } = await importCv(answering(extraction), { text: source, lang: "es" });
    expect(cv.experience[0].role).toBe("Cajera");
  });

  it("keeps the order of the text and reads since as a start", () => {
    const text = "Laura Prueba\nEducation\nB.A. in Design, Escuela Ficticia\nWork\nCajera, Tienda\n- Cobro en caja\nRoles\nFounder, Taller (since Apr 2026)\nJudge, 2024";
    const cv = toCv({
      ...extraction,
      experience: [{ role: "Cajera", company: "Tienda", location: "", start: "", end: "", bullets: ["Cobro en caja"] }],
      education: [{ degree: "B.A. in Design", school: "Escuela Ficticia", start: "", end: "", details: "" }],
      custom: [{ title: "Roles", entries: [
        { title: "Founder", subtitle: "Taller", location: "", start: "", end: "Apr 2026", bullets: [] },
        { title: "Judge", subtitle: "", location: "", start: "2024", end: "", bullets: [] },
      ] }],
      order: ["experience", "education", "Roles"],
    }, text, "en");
    expect(cv.sectionOrder.slice(0, 3)).toEqual(["summary", "education", "experience"]);
    expect(cv.custom[0].entries.map(({ start, end }) => [start, end])).toEqual([["Apr 2026", ""], ["", "2024"]]);
  });

  it("puts a sidebar after the main column and finds sections the model listed by their heading", () => {
    const text = "Laura Prueba\nCaja, Excel\nIdiomas\nInglés B1\nPerfil\nTrabajo en tiendas\nCajera, Tienda\n- Cobro en caja";
    const cv = toCv({ ...extraction, summary: "Trabajo en tiendas", experience: [{ ...extraction.experience[0], bullets: ["Cobro en caja"] }], skills: [{ label: "", items: ["Caja", "Excel"] }], languages: [{ name: "Inglés", level: "B1" }], order: ["Lo que sé", "Idiomas", "summary", "experience"] }, text, "es");
    expect(cv.sectionOrder.slice(0, 4)).toEqual(["summary", "experience", "skills", "languages"]);
  });

  it("accepts an answer that came in several objects", async () => {
    const model = answering(extraction);
    const generate = model.doGenerate;
    const text = Object.entries(extraction).map(([key, value]) => JSON.stringify({ [key]: value })).join("");
    model.doGenerate = async (options) => ({ ...(await generate(options)), content: [{ type: "text", text }] });
    const { cv, usage } = await importCv(model, { text: source, lang: "es" });
    expect(cv.experience[0].role).toBe("Cajera");
    expect(usage).toBeDefined();
  });

  it("says the text is too long when the answer was cut", async () => {
    const model = answering(extraction);
    const generate = model.doGenerate;
    model.doGenerate = async (options) => ({
      ...(await generate(options)),
      content: [{ type: "text", text: '{"lang":' }],
      finishReason: { unified: "length", raw: undefined },
    });
    await expect(importCv(model, { text: source, lang: "es" })).rejects.toThrow("too_large");
  });
});
