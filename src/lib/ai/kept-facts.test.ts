import { describe, expect, it } from "vitest";
import { inventedLevel } from "./language-level";
import { lostBullet } from "./wording";

describe("lostBullet", () => {
  const before = ["Diseño carteles para la tienda", "Preparé declaraciones de 14 clientes", "Atiendo proveedores"];
  it("catches a list that lost lines nobody asked to remove", () =>
    expect(lostBullet(before, ["Diseño carteles para la tienda", "Tomo fotos"], "agrega que también tomo fotos")).toBe(before[1]));
  it("lets the person remove or shorten", () => {
    expect(lostBullet(before, before.slice(0, 2), "quita lo de proveedores")).toBeNull();
    expect(lostBullet(before, before.slice(0, 1), "Make it shorter")).toBeNull();
  });
  it("lets two lines become one", () =>
    expect(lostBullet(before, ["Diseño carteles y atiendo proveedores", before[1]], "mejora la redacción")).toBeNull());
  it("ignores rewrites that keep every line", () => expect(lostBullet(["Cobro"], ["Manejo la caja"], "mejóralo")).toBeNull());
});

describe("inventedLevel", () => {
  it.each([
    ["Nativo", "Hablo español e inglés", true],
    ["Conversational", "I speak English and Spanish", true],
    ["Intermediate", "mi inglés es intermedio", false],
    ["Avanzado", "tengo B2 y lo hablo fluido", false],
    ["B2", "tengo B2 de inglés", false],
    ["Native", "el español es mi lengua materna", false],
  ])("%s after %s: %s", (level, said, invented) => expect(inventedLevel(level, said)).toBe(invented));
});
