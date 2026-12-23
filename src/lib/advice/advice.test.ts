import { describe, expect, it } from "vitest";
import { sampleCv } from "../ai/fixtures";
import { checkImprovements, checkMatch, checkPaths, isQuoted, searchUrl } from "./check";
import { looksLikeJobAd } from "./job-ad";
import { borrowedWord, concreteWords } from "./words";

const cv = sampleCv();
const NOW = new Date("2026-12-22");
const status = (what: string, quote: string, said = "") => checkMatch({ requirements: [{ what, status: "have", quote }] }, cv, said, NOW).requirements[0].status;

describe("quotes", () => {
  it("accepts text of the CV, whatever its accents, case or spaces", () => {
    expect(isQuoted(cv, "capacite a 4  cajeros")).toBe(true);
    expect(isQuoted(cv, "Supervisora, Abarrotes Ficticios")).toBe(true);
  });
  it("refuses made-up text, parts of words, ids and nothing", () => {
    for (const quote of ["Manejé SAP", "Capacité a 40 cajeros", "cajer", "job1", "", "-"]) expect(isQuoted(cv, quote), quote).toBe(false);
  });
});

describe("what the ad asks for", () => {
  it("keeps what the CV proves", () => {
    expect(status("Capacitar personal", "Capacité a 4 cajeros")).toBe("have");
    expect(status("Manejo de Excel", "Excel")).toBe("have");
    expect(status("3 años de experiencia", "Supervisora")).toBe("have");
  });
  it("finds proof in the person's own sections and takes one option of several", () => {
    const own = { ...cv, custom: [{ id: "s", title: "Publications", entries: [{ id: "p", title: "Fetal hearts, MICCAI 2026", subtitle: "", location: "", start: "", end: "", bullets: [] }, { id: "q", title: "M.Sc. in AI", subtitle: "", location: "", start: "", end: "", bullets: [] }] }] };
    const own_ = (what: string, quote: string) => checkMatch({ requirements: [{ what, status: "have", quote }] }, own, "", NOW).requirements[0].status;
    expect(own_("Papers in MICCAI or ISBI", "Fetal hearts, MICCAI 2026")).toBe("have");
    expect(own_("PhD or MSc in AI", "M.Sc. in AI")).toBe("have");
    expect(own_("AWS or similar", "M.Sc. in AI")).toBe("ask");
    expect(own_("PhD in AI", "M.Sc. in AI")).toBe("ask");
  });
  it("turns a false quote into a question and drops the quote", () => {
    expect(checkMatch({ requirements: [{ what: "SAP", status: "have", quote: "Usé SAP a diario" }] }, cv, "", NOW).requirements[0]).toEqual({ what: "SAP", status: "ask", quote: "" });
  });
  it("does not let a real quote prove something else", () => {
    expect(status("Manejo de SAP", "Excel")).toBe("ask");
    expect(status("10 años de experiencia", "Supervisora")).toBe("ask");
  });
});

it("keeps addresses, prices and false strengths out of the paths", () => {
  const card = checkPaths(
    {
      paths: [
        {
          role: "Gerente", why: "Ya supervisas.",
          have: [{ what: "Capacitar", quote: "Capacité a 4 cajeros" }, { what: "Finanzas", quote: "Llevé las finanzas" }],
          missing: ["Presupuestos", "Curso en www.ejemplo.com"],
          learn: [{ topic: "Finanzas básicas", kind: "course" }, { topic: "Curso de $500 MXN", kind: "course" }],
        },
      ],
    },
    cv,
  );
  expect(card.paths[0]).toMatchObject({ have: [{ what: "Capacitar" }], missing: ["Presupuestos"], learn: [{ topic: "Finanzas básicas" }] });
  expect(searchUrl("a&b=c")).toBe("https://www.google.com/search?q=a%26b%3Dc");
});

it("asks the person for figures and dates, whatever the model says", () => {
  const item = { why: "x", quote: "no está", needs: "change" as const };
  const { items } = checkImprovements({ items: [{ title: "Agrega cuántos clientes atiendes", ...item }, { title: "Escribe un perfil", ...item }] }, cv);
  expect(items.map(({ needs, quote }) => [needs, quote])).toEqual([["fact", ""], ["change", ""]]);
});

describe("words of the ad", () => {
  const ad = "Buscamos auxiliar de almacén. Requisitos: manejo de SAP y montacargas, licencia tipo B, certificación LEAN, 5 años de experiencia. Conocimiento de Salesforce.";
  const known = "Auxiliar en bodega. Ayudé con el inventario y atendí clientes.";
  const leak = (text: string, said = "") => borrowedWord([text], `${known}\n${said}`, [{ text: ad }]);

  it("finds the ones nobody said", () => {
    expect(leak("Inventario en SAP")).toBe("SAP");
    expect(leak("Manejé montacargas")).toBe("montacargas");
    expect(leak("Uso de salesforce")).toBe("salesforce");
    expect(leak("5 años en bodega")).toBe("5");
    expect(leak("Certificación Lean")).toBe("Certificación");
  });
  it("lets them in once the person says so, and leaves honest rewrites alone", () => {
    expect(leak("Inventario en SAP", "sí, usé SAP dos años")).toBeNull();
    expect(leak("Auxiliar de bodega con experiencia en inventario y servicio a clientes.")).toBeNull();
    expect(leak("Apoyé en el conteo del inventario")).toBeNull();
  });
  it("with loose ideas only looks at tools and figures", () => {
    const ideas = [{ text: "Aprende a usar Power BI para mostrar tablas", concreteOnly: true }];
    expect(borrowedWord(["Tablas en Power BI"], known, ideas)).toBe("Power");
    expect(borrowedWord(["Hice tablas"], known, ideas)).toBeNull();
  });
  it("recognizes names and figures", () => expect(concreteWords("Manejo de Excel, SAP y 3 idiomas")).toEqual(["Excel", "SAP", "3"]));
});

describe("an ad pasted in the box", () => {
  it("is noticed in both languages", () => {
    expect(looksLikeJobAd(`Empresa líder solicita cajera. Vacante en Puebla. Requisitos: preparatoria, experiencia mínima de 1 año. Ofrecemos: sueldo base, prestaciones de ley. Horario de lunes a sábado. ${"Buen ambiente. ".repeat(12)}`)).toBe(true);
    expect(looksLikeJobAd(`We’re looking for a nurse. Requirements: license, 2 years of experience. We offer benefits. Apply today. ${"Great team. ".repeat(20)}`)).toBe(true);
  });
  it("is not confused with the person's own story", () => {
    expect(looksLikeJobAd(`En mi trabajo tenía muchas responsabilidades: abría la tienda, contaba el inventario y atendía clientes. ${"También hacía cortes de caja. ".repeat(12)}`)).toBe(false);
  });
});
