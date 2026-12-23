import { describe, expect, it } from "vitest";
import { emptyCv } from "../cv/schema";
import { omittedLines } from "./omitted";

describe("omittedLines", () => {
  const cv = { ...emptyCv("es"), summary: "Diez años en almacén y logística", skills: [{ id: "s", label: "", items: ["Inventario"] }] };
  it("lists what the CV does not have, and nothing else", () => {
    const file = "RESUMEN\nDiez años en almacen y logística\nInventario\nLicencia de conducir tipo B vigente\nPágina 1 de 2\nEstado civil: soltera";
    expect(omittedLines(file, cv)).toEqual(["Licencia de conducir tipo B vigente", "Estado civil: soltera"]);
  });
});
