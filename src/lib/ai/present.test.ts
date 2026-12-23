import { describe, expect, it } from "vitest";
import { emptyCv, type Cv } from "../cv/schema";
import { deniesLife, editsFor } from "./after-decision";
import { sampleCv } from "./fixtures";
import { asksForPresent, presentParts } from "./present";

const full: Cv = {
  ...sampleCv(),
  summary: "Supervisora de tienda.",
  custom: [{ id: "p", title: "Publications", entries: [{ id: "p1", title: "A paper", subtitle: "", location: "", start: "", end: "", bullets: [] }] }],
};

describe("asksForPresent", () => {
  it.each([
    "Next, add a short summary at the top.", "How about a professional summary?", "Would you like to add a summary?", "Your resume is missing a summary.",
    "Agrega un resumen breve arriba.", "¿Quieres agregar un perfil profesional?", "What's your phone number?", "¿Cuál es tu correo?", "Add your phone and email.",
    "You could add a publications section.", "Agrega una sección de habilidades.", "Add dates to your jobs.",
    "What month and year did you start at Larkspur?", "¿Sigues ahí o ya te fuiste?", "What's your actual end date, or are you still there?",
  ])("%s", (text) => {
    expect(asksForPresent(text, full)).toBe(true);
    expect(asksForPresent(text, emptyCv("en"))).toBe(false);
  });
  it.each([
    "Add the 14 clinics to your summary.", "Your summary could name the clinics.", "Do you speak any other languages?", "How many people do you train?",
    "Agrega a tu resumen cuántas tiendas llevas.", "¿Qué otras habilidades tienes?", "Did you answer the phone there?", "How many people started with you?", "¿Qué hiciste ahí?",
  ])("leaves %s", (text) => expect(asksForPresent(text, full)).toBe(false));
  it("lists what is there", () => expect(presentParts(full)).toBe("summary, phone, email, location, job dates, skills, sections of their own"));
});

describe("deniesLife", () => {
  it.each(["I can't add those because they didn't happen.", "That never happened.", "No puedo inventar eso porque no pasó de verdad.", "Eso no es real.", "Those aren't real."])("%s", (text) => {
    expect(deniesLife(text)).toBe(true);
    expect(editsFor(full, "en", false)(text)).toBe("I only put in what you tell me. ");
  });
  it.each(["I only put in what you tell me.", "¿Qué pasó con ese trabajo?", "What happened next?", "Add your real job title.", "No pasa nada, lo dejamos así."])("leaves %s", (text) => expect(deniesLife(text)).toBe(false));
  it("cuts a suggestion for what is there only after a yes", () => {
    expect(editsFor(full, "en", true)("Add a summary.")).toBe("");
    expect(editsFor(full, "en", false)("Add a summary.")).toBe("Add a summary.");
  });
});

/** What the model answered in the evals to people whose resume has every date. */
describe("follow-ups seen in the evals", () => {
  const dated: Cv = { ...full, education: [{ id: "e", degree: "M.Sc.", school: "Example", start: "2020", end: "2022", details: "" }] };
  it.each([
    'Your current job says "2+ years" as the end date—what month and year did you start at Larkspur Health, or are you still there now?',
    "¿Sigues ahí o ya te fuiste?",
    'One thing that would help: the first job says "2+ years" as the end date, but today is late 2026, so I need the actual month you started to calculate how long you\'ve been there.',
    "¿Sigues en ese puesto o ya terminaste?",
    "¿Qué año terminaste tu maestría, 2022?",
    "What's your actual end date, or are you still there now?",
    "¿Cuándo empezó exactamente en Larkspur Health, en octubre de 2024?",
  ])("cuts %s", (text) => expect(editsFor(dated, "en", true)(text)).toBe(""));
});
