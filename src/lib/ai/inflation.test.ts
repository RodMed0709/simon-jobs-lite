import { describe, expect, it } from "vitest";
import { emptyCv, type Cv } from "../cv/schema";
import { saidBy } from "./chat";
import { repairProposal } from "./proposal-repair";
import { proposalGap } from "./proposal-rules";
import { inflatedVerb, inflatesTranslation, inventedTask, lostHelp, restoreBullets } from "./wording";

const cv: Cv = {
  ...emptyCv("es"),
  experience: [
    { id: "e1", role: "Auxiliar", company: "Abarrotes Luna", location: "", start: "2022", end: "Actual", bullets: ["Ayudé con el inventario"] },
  ],
};
const rewrite = (bullet: string) => ({
  reason: "x",
  operations: [{ op: "updateExperience" as const, id: "e1", patch: { bullets: [bullet] } }],
});

describe("inflated verbs", () => {
  it.each(["Supervisé el inventario", "Gestiono el inventario", "Dirigí el inventario", "Lideré el inventario"])("refuses %s", (bullet) => {
    expect(proposalGap(rewrite(bullet), cv, "mejora la redacción")).toMatch(/claims more responsibility/);
  });

  it("accepts a rewrite at the same level", () => {
    expect(proposalGap(rewrite("Ayudé a llevar el control del inventario"), cv, "")).toBeNull();
  });

  it("accepts the verb once the person says it, in any form", () => {
    expect(proposalGap(rewrite("Supervisé a 3 personas"), cv, "ahora superviso a 3 personas")).toBeNull();
  });

  it("judges whole words when the stem is short", () => {
    expect(inflatedVerb("Trabajé en Toledo con ledes", "")).toBeNull();
    expect(inflatedVerb("Led the team", "helped the team")).toBe("led");
    expect(inflatedVerb("Led the team", "I lead the team")).toBeNull();
  });
});

describe("lost help", () => {
  const before = ["Atendí caja", "Ayudé a capacitar a 3 compañeras"];
  it("refuses a rewrite that takes the credit", () => {
    expect(lostHelp(before, ["Atendí la caja", "Capacité a 3 compañeras"], "Polish the wording")).toBe("Ayudé a capacitar a 3 compañeras");
    expect(lostHelp(["Helped train 3 people"], ["Trained 3 people"], "")).toBe("Helped train 3 people");
  });
  it("is not fooled when the word moves to another bullet", () => {
    expect(lostHelp(before, ["Ayudé con la caja", "Capacité a 3 compañeras"], "")).toBe("Ayudé a capacitar a 3 compañeras");
  });
  it("accepts keeping it, removing the bullet, or the person's own words", () => {
    expect(lostHelp(before, ["Atendí la caja", "Apoyé en la capacitación de 3 compañeras"], "")).toBeNull();
    expect(lostHelp(before, ["Atendí la caja"], "quita lo de capacitar")).toBeNull();
    expect(lostHelp(before, ["Atendí caja", "Capacité a 3 compañeras"], "en realidad yo las capacité sola")).toBeNull();
  });
});

describe("mending instead of giving up", () => {
  const job = { ...cv, experience: [{ ...cv.experience[0], bullets: ["Ayudé con el inventario", "atendi clientes"] }] };
  const call = (value: unknown) => JSON.parse(repairProposal(JSON.stringify(value), job, "mejora la redacción")!);

  it("puts back only the bullet that took credit", () => {
    expect(restoreBullets(job.experience[0].bullets, ["Controlé el inventario", "Atendí a clientes"], "")).toEqual(["Ayudé con el inventario", "Atendí a clientes"]);
    const fixed = call({ reason: "x", operations: [{ op: "updateExperience", id: "e1", patch: { bullets: ["Supervisé el inventario", "Atendí a clientes"] } }] });
    expect(fixed.operations[0].patch.bullets).toEqual(["Ayudé con el inventario", "Atendí a clientes"]);
    expect(proposalGap(fixed, job, "")).toBeNull();
  });

  it("does not accept a verb only because another job has it", () => {
    const other = { ...job, summary: "Supervisé una tienda" };
    expect(proposalGap(rewrite("Superviso el inventario"), other, "")).toMatch(/claims more/);
  });

  it("cuts code that leaked into the reason", () => {
    expect(call({ reason: 'Más claro."} </invoke>', operations: [{ op: "setSummary", value: "Hola" }] }).reason).toBe("Más claro.");
  });

  it("closes the earlier job on the day of the promotion", () => {
    const item = { role: "Encargada", company: "Abarrotes Luna", location: "", start: "Nov 2026", end: "Actual", bullets: ["Abro la tienda"] };
    const value = { reason: "x", operations: [{ op: "addExperience", item }, { op: "updateExperience", id: "e1", patch: { end: "Oct 2026" } }] };
    expect(proposalGap(value as never, job, "encargada desde noviembre de 2026")).toMatch(/must end/);
    expect(call(value).operations[1].patch.end).toBe("Nov 2026");
  });

  it("takes a short yes as saying what was asked", () => {
    const say = (role: "user" | "assistant", text: string) => ({ id: text, role, parts: [{ type: "text" as const, text }] });
    expect(saidBy([say("assistant", "¿Supervisas a los 5?"), say("user", "Sí")])).toContain("Supervisas");
    expect(saidBy([say("assistant", "¿Supervisas a los 5?"), say("user", "No, solo hago el rol")])).not.toContain("Supervisas");
  });
});

describe("found by the review", () => {
  it("lets the person take out a bullet, whatever words the others share", () => {
    const before = ["Ayudé con el inventario de la tienda", "Atendí clientes en la tienda"];
    expect(lostHelp(before, [before[1]], "quita el punto del inventario")).toBeNull();
    expect(lostHelp(["Provided customer support"], ["Answered customer calls"], "")).toBeNull();
  });
  it("does not take 'ayudé a capacitar' in the chat as having done it alone", () => {
    expect(lostHelp(["Ayudé a capacitar a 3"], ["Capacité a 3"], "ayudé a capacitar gente")).not.toBeNull();
  });
  it.each([["Led a team of 4", "dirigí un equipo de 4"], ["Managed orders", "gestioné pedidos"], ["Trato directamente con clientes", ""], ["Worked directly with clients", ""]])(
    "accepts %s after '%s'", (text, said) => expect(inflatedVerb(text, said)).toBeNull());
  it.each(["Encabecé el turno", "Leading the shift", "Headed the shift", "Responsable de la tienda", "Fui jefa de la tienda", "Dupliqué las ventas"])(
    "refuses %s", (text) => expect(inflatedVerb(text, "trabajé en la tienda")).not.toBeNull());
  it("does not back a figure with the digits of an id", () => {
    const odd = { ...cv, experience: [{ ...cv.experience[0], id: "a-40-b" }] };
    const value = { reason: "x", operations: [{ op: "setSummary" as const, value: "Bajé la merma 40%" }] };
    expect(proposalGap(value, odd, "")).toMatch(/40%/);
  });
});

describe("inflated translations", () => {
  it.each([
    ["Hago el rol de guardias de 5 técnicos", "Supervise 5 technicians on shift rotations"],
    ["Llevé el control del almacén", "Managed the warehouse"],
    ["Ayudé a capacitar a 3 personas", "Trained 3 people"],
    ["Trabajé con el equipo", "Headed the team"],
  ])("refuses %s as %s", (source, translated) => expect(inflatesTranslation(source, translated)).toBe(true));
  it.each([
    ["Coordiné a 5 técnicos", "Managed 5 technicians"],
    ["Encargada de turno", "Shift manager"],
    ["Llevé el control del almacén", "Kept track of the warehouse"],
    ["Apoyé en caja", "Supported checkout"],
    ["Technical Support Specialist", "Especialista en soporte técnico"],
    ["Control de inventarios", "Inventory management"],
  ])("accepts %s as %s", (source, translated) => expect(inflatesTranslation(source, translated)).toBe(false));
});

describe("tasks nobody told", () => {
  const before = ["Atiendo clientes en caja y cobro", "Hago el inventario cada semana de la bodega"];
  const invented = ["Atiendo a clientes en caja, cobro y registro ventas", "Realizo inventario semanal de la bodega y reporto faltantes"];

  it("finds them and puts the originals back", () => {
    expect(inventedTask(before, invented, "mejora la redacción")).toBe("registro ventas");
    expect(inventedTask(["Did inventory"], ["Did inventory and trained staff"], "polish it")).toBe("trained staff");
    expect(restoreBullets(before, invented, "mejora la redacción")).toEqual(before);
  });
  it("accepts an honest rewrite, a merge and what the person said in the chat", () => {
    expect(inventedTask(before, ["Atiendo clientes en caja y proceso pagos", "Realizo inventario semanal de la bodega"], "")).toBeNull();
    expect(inventedTask(before, ["Atiendo clientes en caja, cobro y hago el inventario semanal"], "")).toBeNull();
    expect(inventedTask(before, invented, "también registro las ventas y reporto los faltantes")).toBeNull();
  });
});
