import { describe, expect, it } from "vitest";
import type { Operation } from "../cv/proposal";
import { emptyCv, type Cv } from "../cv/schema";
import { review } from "../state/review";
import { repairProposal } from "./proposal-repair";
import { proposalGap } from "./proposal-rules";
import { addedFrequency, lostSenses } from "./sense";
import { takesCredit } from "./wording";

describe("what a rewrite may not drop", () => {
  it.each([
    ["Closed the register every day and counted inventory every month.", "Closed the register and tracked inventory monthly.", ["every day"]],
    ["Cierro la caja todos los días", "Realizo el cierre de caja", ["todos los dias"]],
    ["Counted stock weekly", "Counted stock", ["weekly"]],
    ["Only answered phones", "Answered phones", ["only"]],
    ["Hice parte de la instalación eléctrica", "Realicé la instalación eléctrica", ["parte de"]],
    ["Entregué pedidos sin errores", "Entregué pedidos", ["sin"]],
    ["A veces abro la tienda", "Abro la tienda", ["a veces"]],
    ["Atiendo a 40 clientes", "Atiendo a clientes", ["40"]],
    ["Served about 30 tables", "Served 30 tables", ["about"]],
  ])("%s -> %s", (before, after, lost) => expect(lostSenses(before, after)).toEqual(lost));

  it.each([
    ["Closed the register every day", "Handled daily register closing"],
    ["Hice cortes de caja diarios y conteos de inventario cada mes", "Realicé cortes de caja todos los días y conteos mensuales de inventario"],
    ["Coordiné a 8 cajeros en dos turnos", "Coordiné a ocho cajeros en 2 turnos"],
    ["Entregué pedidos sin errores", "Entregué pedidos con cero errores"],
    ["Was part of the sales team", "Worked with the sales team"],
    ["Formé parte de la brigada", "Participé en la brigada"],
    ["Revisé 1,200 productos", "Revisé 1200 productos"],
    ["Contesto teléfonos", "Atiendo llamadas telefónicas"],
  ])("lets %s be %s", (before, after) => expect(lostSenses(before, after)).toEqual([]));

  it("notices a frequency nobody said", () => {
    expect(addedFrequency("Conté el inventario a diario", "Conté el inventario")).toBe("a diario");
    expect(addedFrequency("Closed the register daily", "closed the register every day")).toBeNull();
  });
});

const cv: Cv = {
  ...emptyCv("en"),
  experience: [{ id: "e1", role: "Cashier", company: "La Goma", location: "", start: "2020", end: "2023", bullets: ["Closed the register every day.", "helped customers"] }],
};
const change = (...bullets: string[]) => ({ reason: "Clearer and stronger", operations: [{ op: "updateExperience", id: "e1", patch: { bullets } }] as Operation[] });

describe("in a proposal", () => {
  const POLISH = "Improve the wording of my resume without adding new facts.";
  const dropped = change("Closed the register.", "Helped customers at checkout");

  it("refuses the loss, or puts the line back and keeps the rest", () => {
    expect(proposalGap(dropped, cv, POLISH)).toMatch(/every day/);
    const fixed = JSON.parse(repairProposal(JSON.stringify(dropped), cv, POLISH)!);
    expect(fixed.operations[0].patch.bullets).toEqual(["Closed the register every day.", "Helped customers at checkout"]);
  });
  it("obeys the person who asks for it, and the card still says so", () => {
    expect(proposalGap(dropped, cv, "take out the every day part")).toBeNull();
    expect(review(cv, { file: "", said: [], confirmed: [] }, dropped.operations).lost).toContain("every day");
  });
});

describe("credit for what they only helped with", () => {
  it.each([
    ["Trained 3 coworkers in checkout", "I helped train 3 coworkers"],
    ["Capacité a 3 compañeros nuevos", "Ayudé a capacitar a 3 compañeros nuevos"],
    ["Organized the shop inventory", "I assisted with the shop inventory"],
  ])("refuses %s after '%s'", (text, said) => expect(takesCredit(text, said)).not.toBeNull());
  it.each([
    ["Helped train 3 coworkers", "I helped train 3 coworkers"],
    ["Capacité a 3 compañeros", "Ayudé a capacitar a 3 compañeros. Luego yo sola capacité a otros 3 compañeros"],
    ["Answered phones and took messages", "I helped train 3 coworkers and answered phones"],
  ])("accepts %s after '%s'", (text, said) => expect(takesCredit(text, said)).toBeNull());
  it("covers a new job, a new bullet and the summary", () => {
    const said = "I helped train 3 coworkers";
    const item = { role: "Clerk", company: "Lidia", location: "", start: "", end: "", bullets: ["Trained 3 coworkers"] };
    for (const operation of [
      { op: "addExperience", item },
      { op: "setSummary", value: "Cashier who trained 3 coworkers." },
      change(...cv.experience[0].bullets, "Trained 3 coworkers").operations[0],
    ] as Operation[]) expect(proposalGap({ reason: "x", operations: [operation] }, cv, said), operation.op).toMatch(/helped/);
  });
});

describe("found by the measured set", () => {
  const nurse: Cv = {
    ...cv,
    experience: [{ ...cv.experience[0], bullets: ["give medication to 12 patients"] }],
    education: [{ id: "s", degree: "", school: "", start: "", end: "", details: "Volunteered and did part of the catalog" }],
    certifications: [{ id: "c1", name: "CPR", issuer: "", date: "" }],
  };
  const gap = (...operations: unknown[]) => proposalGap({ reason: "x", operations: operations as Operation[] }, nurse, "Polish it");
  it("lets a nurse administer medication", () => {
    expect(gap({ op: "updateExperience", id: "e1", patch: { bullets: ["Administer medication to 12 patients"] } })).toBeNull();
    expect(gap({ op: "updateExperience", id: "e1", patch: { bullets: ["Administré la clínica de 12 pacientes"] } })).toMatch(/responsibility/);
  });
  it("covers education, issuers and languages", () => {
    expect(gap({ op: "updateEducation", id: "s", patch: { details: "Volunteered cataloging books" } })).toMatch(/part of/);
    expect(gap({ op: "updateCertification", id: "c1", patch: { issuer: "Red Cross" } })).toMatch(/Red Cross/);
    expect(gap({ op: "addLanguage", item: { name: "Spanish", level: "" } })).toMatch(/Spanish/);
    expect(proposalGap({ reason: "x", operations: [{ op: "addLanguage", item: { name: "French", level: "" } }] }, nurse, "hablo francés")).toBeNull();
  });
});

it("the usual ways to say that you helped, in French", () => {
  const told = "j'aidais mon chef avec les factures des fois";
  for (const text of ["Aidé mon chef avec les factures de temps en temps", "Épaulé mon chef avec les factures", "Secondé mon chef avec les factures"]) expect(takesCredit(text, told)).toBeNull();
  expect(takesCredit("Préparé les factures de mon chef", told)).toBeTruthy();
});
