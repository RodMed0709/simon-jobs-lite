import { describe, expect, it } from "vitest";
import type { Cv } from "../cv/schema";
import { findText, spotOfQuote, spotOfRequirement, spotOfTip } from "./locate";
import { sampleDoc } from "./sample";

const cv = sampleDoc("en").cv;
const tip = (title: string, quote = "", on: Cv = cv) => spotOfTip(on, { title, quote });

describe("finding a text", () => {
  const at = (text: string, wanted: string) => {
    const range = findText(text, wanted);
    return range && text.slice(...range);
  };
  it("ignores accents, capitals and spaces, and answers with the original", () => {
    expect(at("Fui  Líder\nTécnica aquí", "lider tecnica")).toBe("Líder\nTécnica");
    expect(at("Lider tecnica", "“Líder técnica.”")).toBe("Lider tecnica");
  });
  it("takes a whole word before a part of one", () => {
    expect(findText("JavaScript, Java", "Java")).toEqual([12, 16]);
    expect(findText("anything", " ")).toBeNull();
    expect(findText("anything", "else")).toBeNull();
  });
});

describe("where a piece of advice goes", () => {
  it("goes to its quote, wherever it is", () => {
    expect(spotOfQuote(cv, "react")).toEqual({ blocks: ["experience.sample-job-2"], text: "react" });
    expect(spotOfQuote(cv, "not there")).toBeNull();
  });
  it("goes to the dates of the job it names", () => {
    expect(tip("Add end date to current Software Engineer role")).toEqual({ blocks: ["experience.sample-job-1.end"], text: "" });
    expect(tip("Agrega la fecha de inicio de tu puesto en Taller Pixel")).toEqual({ blocks: ["experience.sample-job-2.start"], text: "" });
  });
  it("goes to the job, the field or the section it names", () => {
    expect(tip("Say more about Taller Pixel")?.blocks).toEqual(["experience.sample-job-2"]);
    expect(tip("Add your phone number")?.blocks).toEqual(["person.phone"]);
    expect(tip("Group your skills by kind")?.blocks).toEqual(["skills"]);
    expect(tip("Be bolder")).toBeNull();
  });
  it("sends what is missing to where it would go", () => {
    const missing = (what: string, on: Cv = cv) => spotOfRequirement(on, { what, status: "missing", quote: "" })?.blocks;
    expect(missing("Kubernetes")).toEqual(["skills"]);
    expect(missing("Fluent German")).toEqual(["languages"]);
    expect(missing("Kubernetes", { ...cv, sectionOrder: ["summary", "experience"] })).toEqual(["experience"]);
    expect(missing("Kubernetes", { ...cv, sectionOrder: [] })).toBeUndefined();
    expect(spotOfRequirement(cv, { what: "Kubernetes", status: "have", quote: "gone" })).toBeNull();
  });
});
