import { expect, it } from "vitest";
import { emptyCv, type Cv, type Lang } from "../cv/schema";
import { findUnsupported } from "../verify";
import { onlyTranslated } from "./translated";

const cv = (lang: Lang, role: string, bullet: string): Cv => ({
  ...emptyCv(lang),
  experience: [{ id: "e", role, company: "Luna", location: "", start: "2016", end: "", bullets: [bullet] }],
});
const file = "Oficial electricista B\nLuna\n2016\nReviso tres tableros";
const sources = { file, said: [], confirmed: [] };
const before = cv("es", "Oficial electricista B", "Reviso tres tableros");

it("leaves no flag on facts that only changed language", () => {
  const after = cv("en", "Electrical Technician B", "Check three panels");
  const confirmed = onlyTranslated(before, after, sources);
  expect(findUnsupported(after, { ...sources, confirmed })).toEqual([]);
});
it("still flags a number that the translation changed", () => {
  expect(onlyTranslated(before, cv("en", "Electrical Technician B", "Check nine panels"), sources)).not.toContain("nine");
});
it("still flags what had no backing before", () => {
  const invented = cv("es", "Gerente", "Reviso tres tableros");
  expect(onlyTranslated(invented, cv("en", "Manager", "Check three panels"), sources)).not.toContain("Manager");
});
