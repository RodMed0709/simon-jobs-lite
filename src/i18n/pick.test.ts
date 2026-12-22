import { expect, test } from "vitest";
import { pickLang } from "./pick";

test("the chosen language wins, then the one the browser prefers", () => {
  expect(pickLang("es", "en-US")).toBe("es");
  expect(pickLang(undefined, "es-MX,es;q=0.9,en;q=0.8")).toBe("es");
  expect(pickLang(undefined, "en-US,en;q=0.9,es;q=0.8")).toBe("en");
  expect(pickLang(undefined, "fr-FR,es;q=0.4,en;q=0.7")).toBe("en");
  expect(pickLang("xx", null)).toBe("en");
});
