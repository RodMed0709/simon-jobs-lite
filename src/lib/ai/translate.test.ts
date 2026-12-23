import { describe, expect, it } from "vitest";
import { answering, sampleCv } from "./fixtures";
import { keepsFacts, translateCv, translateDate } from "./translate";

describe("translate", () => {
  it("translates dates with fixed words", () => {
    expect(translateDate("Actual", "en")).toBe("Present");
    expect(translateDate("ene 2021", "en")).toBe("Jan 2021");
    expect(translateDate("marzo de 2021", "en")).toBe("March 2021");
    expect(translateDate("Dec 2020", "es")).toBe("Dic 2020");
    expect(translateDate("2021", "en")).toBe("2021");
  });

  it("notices changed numbers, addresses and names", () => {
    expect(keepsFacts("Vendí 1,200", "Sold 1,200", 600, [])).toBe(true);
    expect(keepsFacts("Vendí 1,200", "Sold 1,300", 600, [])).toBe(false);
    expect(keepsFacts("Sitio a.com", "Site b.com", 600, [])).toBe(false);
    expect(keepsFacts("En Casa Sol", "At Sun House", 600, ["Casa Sol"])).toBe(false);
  });

  it("retries a text whose facts changed and then restores the original", async () => {
    const cv = sampleCv();
    const model = answering(
      {
        items: [
          { k: 0, t: "Store Supervisor" },
          { k: 1, t: "Supervisor" },
          { k: 2, t: "Managed 12,000 products" },
          { k: 3, t: "Trained 4 cashiers" },
          { k: 99, t: "Extra" },
        ],
      },
      { items: [{ k: 2, t: "Managed 12,000 products" }] },
    );
    const result = await translateCv(model, { cv, to: "en" });
    expect(result.cv.experience[0]).toMatchObject({
      id: "job1",
      company: "Abarrotes Ficticios",
      end: "Present",
      bullets: ["Ayudé con el inventario de 1,200 productos", "Trained 4 cashiers"],
    });
    expect(result.cv.person).toEqual({ ...cv.person, headline: "Store Supervisor" });
    expect(result.restored).toBe(3);
    expect(cv).toEqual(sampleCv());
    expect(JSON.stringify(model.doGenerateCalls)).not.toContain("laura@example.com");
  });
});
