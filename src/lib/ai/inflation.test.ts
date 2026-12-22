import { describe, expect, it } from "vitest";
import { emptyCv, type Cv } from "../cv/schema";
import { inflatedVerb, lostHelp, proposalGap } from "./chat";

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
