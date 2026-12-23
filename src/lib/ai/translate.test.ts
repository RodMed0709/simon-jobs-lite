import { describe, expect, it } from "vitest";
import { answering, sampleCv } from "./fixtures";
import { isUntranslated, keepsFacts, translateCv, translateDate } from "./translate";
import { dropsCharge, inflatesTranslation } from "./wording";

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

  it.each([["2+ years", "2+ años"], ["más de 2 años", "more than 2 years"], ["Over 3 years", "más de 3 años"], ["18 months", "18 meses"], ["1 año", "1 year"]])("translates the end %s", (date, translated) =>
    expect(translateDate(date, /[ñá]/.test(translated) || translated.endsWith("meses") ? "es" : "en")).toBe(translated));

  it("notices a text left in its language, reworded or not", () => {
    expect(isUntranslated("Own the segmentation model for the clinic", "Work on the segmentation model for the clinic", "es")).toBe(true);
    expect(isUntranslated("Llevo el control de la caja", "Llevo el control de la caja", "en")).toBe(true);
    expect(isUntranslated("Own the model for the clinic", "Soy responsable del modelo de la clínica", "es")).toBe(false);
    expect(isUntranslated("Python, PyTorch", "Python, PyTorch", "es")).toBe(false);
    // "A" is a word of both languages.
    expect(isUntranslated("Review code and help new engineers get started.", "Reviso código y ayudo a nuevos ingenieros a comenzar.", "es")).toBe(false);
  });

  it("keeps who answers for the work", () => {
    expect(inflatesTranslation("Own the segmentation model", "Soy responsable del modelo de segmentación")).toBe(false);
    expect(dropsCharge("Own the segmentation model", "Trabajo en el modelo de segmentación")).toBe(true);
    expect(dropsCharge("Soy responsable de la caja", "Work at the register")).toBe(true);
    expect(dropsCharge("Soy responsable de la caja", "Responsible for the register")).toBe(false);
    expect(inflatesTranslation("Help customers with their own orders", "Soy responsable de los pedidos")).toBe(true);
  });

  it("leaves the original, never a third version", async () => {
    const cv = { ...sampleCv(), lang: "en" as const, summary: "Own the stock model for the store" };
    const wrong = { items: [{ k: 1, t: "Work on the stock model for the store" }] };
    const result = await translateCv(answering(wrong, wrong, wrong), { cv, to: "es" });
    expect(result.cv.summary).toBe(cv.summary);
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
