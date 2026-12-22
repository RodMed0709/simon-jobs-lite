import { describe, expect, it } from "vitest";
import { emptyCv, type Cv } from "../cv/schema";
import { inflatedVerb, proposalGap } from "./chat";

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
