import { describe as suite, expect, it } from "vitest";
import { loadDictionary, type Dictionary } from "../../i18n";
import { langs } from "../lang";
import type { ApiError } from "../cv/contracts";
import { getAt, isProse, removeFact, setAt, typedText } from "./paths";
import { describe, diffWords, touchedBlocks } from "./preview";
import { parts } from "./progress";
import { emptyCv } from "../cv/schema";
import { sampleDoc } from "./sample";

const { cv } = sampleDoc("es");
const job = "experience.sample-job-1";

suite("paths", () => {
  it("finds items by id and lines by position", () => {
    expect(getAt(cv, `${job}.company`)).toBe("Papalote Labs");
    expect(getAt(cv, `${job}.bullets.0`)).toBe("Mantengo 8 servicios en TypeScript y Node.js.");
    expect(getAt(cv, "experience.gone.role")).toBeUndefined();
    expect(setAt(cv, "experience.gone.role", "x")).toBe(cv);
  });

  it("removes only the sentence that states the fact", () => {
    const text = "Llevo la caja. Subí ventas 3.5% en un año. Capacito gente.";
    expect(removeFact(setAt(cv, "summary", text), "summary", "3.5%").summary).toBe("Llevo la caja. Capacito gente.");
  });

  it("empties a short field and drops a list entry", () => {
    expect(getAt(removeFact(cv, `${job}.company`, "Papalote Labs"), `${job}.company`)).toBe("");
    expect(getAt(removeFact(cv, "skills.sample-skill-2.items.0", "Docker"), "skills.sample-skill-2.items")).toEqual(["Git"]);
  });

  it("tells prose from facts", () => {
    expect([isProse("summary"), isProse(`${job}.bullets.0`), isProse(`${job}.end`)]).toEqual([true, true, false]);
    expect(typedText("summary", "a b c", "a X Y c")).toBe("X Y");
    expect(typedText("summary", "a b", "a")).toBe("");
  });
});

suite("before and after", () => {
  it("marks only the words that change", () => {
    expect(diffWords("Atendí a clientes", "Atendí a 20 clientes").after).toEqual([
      { text: "Atendí a", changed: false },
      { text: "20", changed: true },
      { text: "clientes", changed: false },
    ]);
  });

  it("leaves unchanged lines out", () => {
    const { bullets } = cv.experience[0];
    const [group] = describe(cv, [{ op: "updateExperience", id: "sample-job-1", patch: { bullets: [bullets[0], "Otra cosa", bullets[2]] } }], String);
    expect(group.changes).toHaveLength(1);
    expect(group.item).toBe("Ingeniera de software, Papalote Labs");
  });

  it("names the blocks each operation touches", () => {
    expect(
      touchedBlocks(cv, [
        { op: "setPerson", patch: { phone: "1" } },
        { op: "addLanguage", item: { name: "a", level: "b" } },
        { op: "updateSkillGroup", id: "s", patch: { label: "x" } },
        { op: "removeItem", section: "education", id: "e" },
      ]),
    ).toEqual(["person", "languages", "skills.s", "education.e"]);
  });
});

suite("progress", () => {
  const missing = (value: typeof cv) => parts(value).filter((part) => !part.done).map((part) => part.key);

  it("lists what is missing and where to fix it", () => {
    expect(missing(cv)).toEqual(["phone"]);
    expect(missing({ ...cv, experience: [{ ...cv.experience[0], end: "", bullets: [""] }] })).toEqual(["phone", "dates", "bullets"]);
  });

  it("counts a missing job once", () => {
    expect(missing(emptyCv("es"))).toHaveLength(10);
  });

  it("only points to fields that exist", () => {
    const partial = { ...cv, experience: [{ ...cv.experience[0], start: "" }] };
    for (const part of parts(partial)) if (!part.done && "field" in part.fix) expect(getAt(partial, part.fix.field)).toBeDefined();
  });
});

suite("texts", () => {
  const leaves = (value: unknown, path = ""): [string, string][] =>
    typeof value === "string"
      ? [[path, value]]
      : typeof value === "function"
        ? [[path, String(value(2)) + String(value(1))]]
        : Object.entries(value as object).flatMap(([key, inner]) => leaves(inner, `${path}.${key}`));

  it.each(langs)("%s is complete, in the same order and without long dashes", async (lang) => {
    const [es, own] = [leaves(await loadDictionary("es")), leaves(await loadDictionary(lang))];
    expect(own.map(([path]) => path)).toEqual(es.map(([path]) => path));
    for (const [path, text] of own) expect(text, path).toMatch(/^[^\u2013\u2014]+$/);
  });

  it.each(langs.filter((lang) => lang !== "en"))("%s has no text left in English", async (lang) => {
    const [en, own] = [leaves(await loadDictionary("en")), leaves(await loadDictionary(lang))];
    // Names, and words both languages write alike.
    const alike = own.filter(([, text], i) => text === en[i][1] && text.split(" ").length > 2 && !/Simón Jobs Lite$/.test(text));
    expect(alike).toEqual([]);
  });

  it("explains every API error", async () => {
    const codes: ApiError[] = ["needs_account", "limit_ip", "limit_global", "too_large", "bad_request", "model_error"];
    const texts: Dictionary[] = await Promise.all(langs.map(loadDictionary));
    for (const { apiErrors } of texts) for (const code of codes) expect(apiErrors[code]).toBeTruthy();
  });
});
