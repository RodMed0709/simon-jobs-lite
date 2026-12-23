import { describe, expect, it } from "vitest";
import { emptyCv } from "../cv/schema";
import { layoutPage } from "../import/pdf-layout";
import { findUnsupported } from "../verify";
import { removeFact } from "./paths";
import { review } from "./review";

const timed = (run: () => unknown) => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

describe("input meant to freeze the page", () => {
  it("survives a long run of digits", () => {
    const said = ["1 ".repeat(3000)];
    expect(timed(() => findUnsupported({ ...emptyCv("es"), summary: said[0].slice(0, 1500) }, { file: "", said, confirmed: [] }))).toBeLessThan(1500);
  });
  it("survives a page with thousands of loose pieces", () => {
    const items = Array.from({ length: 4000 }, (_, i) => ({ str: "a", transform: [10, 0, 0, 10, (i * 37) % 600, (i * 13) % 800], width: 5, height: 10 }));
    expect(timed(() => layoutPage(items))).toBeLessThan(1500);
  });
});

describe("facts", () => {
  it("removes only the sentence with that exact figure", () => {
    const cv = { ...emptyCv("es"), summary: "Tengo 15 años en ventas. Abrí 5 tiendas." };
    expect(removeFact(cv, "summary", "5").summary).toBe("Tengo 15 años en ventas.");
  });
  it("points out levels, places and tools nobody mentioned", () => {
    const cv = { ...emptyCv("es"), languages: [{ id: "l", name: "Inglés", level: "Básico" }], summary: "Vendo en tienda" };
    const found = review(cv, { file: "", said: ["vendo en tienda y hablo inglés básico"], confirmed: [] }, [
      { op: "updateLanguage", id: "l", patch: { level: "Avanzado" } },
      { op: "setSummary", value: "Vendo en tienda usando SAP y Salesforce" },
    ]);
    expect(found.unmentioned).toEqual(["Avanzado", "SAP", "Salesforce"]);
  });
});
