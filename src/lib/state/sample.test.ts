import { describe, expect, it } from "vitest";
import { langs } from "../lang";
import type { Cv } from "../cv/schema";
import { isStillSample, sampleDoc } from "./sample";

const doc = sampleDoc("es");
const edited = (change: (cv: Cv) => void, origin = doc.origin) => {
  const cv = structuredClone(doc.cv);
  change(cv);
  return isStillSample({ origin, cv });
};
const job = (company: string): Cv["experience"][number] => ({ id: company, role: "Cajera", company, location: "", start: "2020", end: "2021", bullets: ["Atendí la caja."] });
const mine = (cv: Cv) => (cv.person = { ...cv.person, name: "Laura Prueba", email: "laura@correo.mx" });

describe("the sample is downloaded without signing up", () => {
  it.each(langs)("as it opens in %s", (lang) => expect(isStillSample(sampleDoc(lang))).toBe(true));

  it("after trying things on it", () => {
    expect(edited((cv) => cv.experience.unshift({ ...job("Papalote Labs"), role: "Líder técnica" }))).toBe(true);
    expect(edited((cv) => void (cv.person.phone = "222 000 1234"))).toBe(true);
    expect(edited((cv) => void (cv.person.email = ""))).toBe(true);
    expect(edited((cv) => cv.experience.push(job("Tienda Uno"), job("Tienda Dos")))).toBe(true);
    expect(edited((cv) => void cv.experience.pop())).toBe(true);
    expect(edited((cv) => void ((cv.lang = "en"), (cv.summary = "Something else"), (cv.skills = [])))).toBe(true);
  });
});

describe("a resume of one's own is not the sample", () => {
  it.each(["file", "scratch"] as const)("one that came from %s, whatever it says", (origin) => expect(edited(() => {}, origin)).toBe(false));

  it("nor the sample turned into another person", () => {
    expect(edited(mine)).toBe(false);
    expect(edited((cv) => void (cv.person.name = "Laura Prueba"))).toBe(false);
    expect(edited((cv) => void (cv.person.name = ""))).toBe(false);
    expect(edited((cv) => void (cv.person.email = "laura@correo.mx"))).toBe(false);
  });

  it("nor one that kept the made-up name over another career", () => {
    expect(edited((cv) => void (cv.experience = [job("Tienda Uno"), job("Tienda Dos")]))).toBe(false);
    expect(edited((cv) => void ((cv.experience = [job("Tienda Uno")]), (cv.education = [])))).toBe(false);
    expect(edited((cv) => void ((cv.experience = []), (cv.education = [])))).toBe(false);
  });
});
