import { describe, expect, it } from "vitest";
import { emptyCv } from "../cv/schema";
import { sentences } from "../text";
import { keepNames, keepSummaryNames, lostName, nameGap } from "./names";

describe("names in a rewrite", () => {
  const line = "Built a screening tool at a Halcyon Foundation-funded company, used in 14 clinics in Kenya";
  it.each([
    [line, "Built a screening tool used in 14 clinics in Kenya", "Halcyon"],
    [line, "At a Halcyon Foundation-funded company, built a screening tool used in 14 clinics in Kenya", null],
    ["Vendí seguros de Mutual Roble en Mérida", "Vendí seguros en Mérida", "Mutual"],
    ["Gané el premio al mejor vendedor", "Fui el mejor vendedor", "premio"],
    ["Teach math with GeoGebra", "Teach math", "GeoGebra"],
    ["Sold bread and took orders", "Took orders and sold bread", null],
    ["Cubrí 12 rutas", "Cubrí rutas", "12"],
  ])("%s => %s", (before, after, lost) => expect(lostName(before, after)).toBe(lost));

  it("puts back only the bullet that lost one, and keeps the new order", () =>
    expect(keepNames([line, "Write the data pipeline"], ["Write and maintain the data pipeline", "Built a screening tool used in 14 clinics in Kenya"])).toEqual(["Write and maintain the data pipeline", line]));

  it("adds the sentence of the summary that was left out", () =>
    expect(keepSummaryNames("Engineer with an M.Sc. in Computing. 1st place at the ISBI 2025 challenge.", "Engineer with an M.Sc. in Computing who builds models.")).toBe(
      "Engineer with an M.Sc. in Computing who builds models. 1st place at the ISBI 2025 challenge."));
  it("keeps the old summary when its opening lost the degree", () => {
    const before = "Contadora con maestría en Finanzas. Llevo impuestos.";
    expect(keepSummaryNames(before, "Contadora que lleva impuestos.")).toBe(before);
  });
  it("tells the model what is gone", () => {
    const cv = { ...emptyCv("en"), summary: "Nurse at Lirio Clinic." };
    expect(nameGap({ op: "setSummary", value: "Nurse." }, cv)).toContain("Lirio");
  });
  it("does not end a sentence at an abbreviation", () =>
    expect(sentences("I hold an M.Sc. in Computing. Worked with Dr. Sample et al. Later I taught. 2 awards.")).toEqual(["I hold an M.Sc. in Computing.", "Worked with Dr. Sample et al. Later I taught.", "2 awards."]));
});
