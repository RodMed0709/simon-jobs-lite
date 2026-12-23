import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cvSchema, emptyCv, type Cv } from "../cv/schema";
import { extractText } from "../import";
import { listZip, readZipText } from "../import/zip";
import { extremeCv, longCv, sectionsCv, shortCv } from "./fixtures";
import { cvAccents, cvStyles, cvToDocx, fileName, usesAccent } from "./index";
import { buildModel, type CvModel } from "./model";
import { renderPdf } from "./pdf";

const fonts = join(process.cwd(), "public", "fonts") + "/";
/** Set CV_SAMPLES to a folder to keep the files and look at them. */
const samples = process.env.CV_SAMPLES;
const cvs = { short: shortCv, long: longCv, extreme: extremeCv, sections: sectionsCv };
const accent = cvAccents[0];
/** A red PNG of one pixel. */
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const cases = Object.entries(cvs).flatMap(([name, cv]) => cvStyles.map((style) => ({ name, cv, style })));

async function keep(blob: Blob, name: string) {
  if (!samples) return;
  mkdirSync(samples, { recursive: true });
  writeFileSync(join(samples, name), new Uint8Array(await blob.arrayBuffer()));
}

/** Every piece of text the model prints, in order. */
function printed(model: CvModel): string[] {
  return [
    model.name,
    model.headline,
    ...model.contact.map((c) => c.text),
    ...model.sections.flatMap((s) => [
      s.heading,
      ...(s.kind === "text" ? s.paragraphs : []),
      ...(s.kind === "inline" ? s.items : []),
      ...(s.kind === "lines" ? s.lines.flatMap((l) => [l.label, l.text, l.dates]) : []),
      ...(s.kind === "entries"
        ? s.entries.flatMap((e) => [e.title, e.dates, e.subtitle, e.place, ...e.paragraphs, ...e.bullets])
        : []),
    ]),
  ].filter(Boolean);
}

/** Line breaks fall anywhere, so the comparison ignores white space. */
const squash = (text: string) => text.replace(/\s+/g, "");

function expectAllText(cv: Cv, text: string) {
  const flat = squash(text);
  expect(printed(buildModel(cv)).filter((piece) => !flat.includes(squash(piece)))).toEqual([]);
}

function expectSectionOrder(cv: Cv, text: string) {
  const lines = text.split("\n").map((l) => l.trim());
  const positions = buildModel(cv).sections.map((s) => lines.indexOf(s.heading));
  expect(positions).not.toContain(-1);
  expect(positions).toEqual([...positions].sort((a, b) => a - b));
}

describe("fixtures", () => {
  it.each(Object.entries(cvs))("%s follows the schema", (_, cv) => {
    expect(cvSchema.safeParse(cv).success).toBe(true);
  });
});

describe("PDF", () => {
  it.each(cases)("$name $style keeps all the text, in order", async ({ name, cv, style }) => {
    const blob = await renderPdf(cv, style, accent, fonts);
    await keep(blob, `${name}-${style}.pdf`);
    expect(blob.type).toBe("application/pdf");
    const text = await extractText(new File([blob], "cv.pdf"));
    // Page numbers land in the middle of the text of a long CV.
    const footer = new RegExp(`^${cv.person.name}\\s+·\\s+\\d+ / \\d+$`, "gm");
    if (name === "long") expect(text.match(footer)?.length).toBeGreaterThan(1);
    // No PDF font here has an emoji; it is left out on purpose.
    expectAllText(JSON.parse(JSON.stringify(cv).replace(" 🚀", "")), text.replace(footer, ""));
    expectSectionOrder(cv, text);
  });

  it("renders an empty CV", async () => {
    expect((await renderPdf(emptyCv("es"), "harvard", accent, fonts)).size).toBeGreaterThan(500);
  });
});

describe("characters without a glyph", () => {
  const named = (name: string): Cv => ({ ...shortCv, person: { ...shortCv.person, name } });

  it("stops the PDF when a letter would be lost, and says which", async () => {
    await expect(renderPdf(named("Ana 王小明"), "ats", accent, fonts)).rejects.toMatchObject({
      code: "unsupported_characters", characters: "王小明",
    });
  });

  it("keeps them in Word", async () => {
    const text = await extractText(new File([await cvToDocx(named("Ana 王小明"), "ats")], "cv.docx"));
    expect(text).toContain("王小明");
  });
});

describe("DOCX", () => {
  it.each(cases)("$name $style keeps all the text, in order", async ({ name, cv, style }) => {
    const blob = await cvToDocx(cv, style);
    await keep(blob, `${name}-${style}.docx`);
    const text = await extractText(new File([blob], "cv.docx"));
    expectAllText(cv, text);
    expectSectionOrder(cv, text);
  });

  it("uses Word's own title and heading styles", async () => {
    const bytes = new Uint8Array(await (await cvToDocx(shortCv, "ats")).arrayBuffer());
    const entry = listZip(bytes).find((e) => e.name === "word/document.xml");
    const xml = await readZipText(bytes, entry!);
    for (const style of ["Title", "Heading1", "Heading2"]) expect(xml).toContain(`<w:pStyle w:val="${style}"/>`);
  });
});

describe("photo", () => {
  const photo = { src: `data:image/png;base64,${PIXEL}`, shape: "circle" as const };

  it.each(cvStyles)("%s prints it only if it is the style with a photo", async (style) => {
    const pdf = Buffer.from(await (await renderPdf(shortCv, style, accent, fonts, photo)).arrayBuffer());
    expect(pdf.includes("/Subtype /Image")).toBe(style === "photo");
    const word = listZip(new Uint8Array(await (await cvToDocx(shortCv, style, accent, photo)).arrayBuffer()));
    expect(word.some((entry) => /^word\/media\/.+\.png$/.test(entry.name))).toBe(style === "photo");
  });

  it("leaves the text whole and in order, with a photo or without", async () => {
    for (const picture of [photo, undefined]) {
      const files = [new File([await renderPdf(shortCv, "photo", accent, fonts, picture)], "cv.pdf"), new File([await cvToDocx(shortCv, "photo", accent, picture)], "cv.docx")];
      for (const file of files) {
        const text = await extractText(file);
        expectAllText(shortCv, text);
        expectSectionOrder(shortCv, text);
        expect(text.trimStart().startsWith(shortCv.person.name)).toBe(true);
      }
    }
  });
});

describe("model", () => {
  const model = buildModel(extremeCv);

  it("hides empty sections, sections left out and empty items", () => {
    expect(buildModel(emptyCv("en")).sections).toEqual([]);
    expect(model.sections.map((s) => s.key)).toEqual(["languages", "skills", "experience", "summary", "education"]);
    const experience = model.sections.find((s) => s.kind === "entries");
    expect(experience?.kind === "entries" && experience.entries.map((e) => e.title)).toEqual([
      "Empresa sin puesto, S.A. de C.V.", extremeCv.experience[2].role, "Voluntaria",
    ]);
  });

  it("prints the person's own sections and titles, without the empty and hidden ones", () => {
    const { sections } = buildModel(sectionsCv);
    expect(sections.map((s) => s.heading)).toEqual(["Perfil profesional", "Trayectoria", "Proyectos", "Educación", "Voluntariado", "Habilidades", "Intereses"]);
    expect(sections[6]).toMatchObject({ kind: "entries", entries: [{ title: "", bullets: ["Encuadernación", "Ciclismo de montaña"] }] });
  });

  it("links web and mail addresses only", () => {
    expect(model.contact.find((c) => c.text.startsWith("javascript"))?.href).toBeUndefined();
    expect(model.contact[0].href).toMatch(/^mailto:/);
  });

  it("writes the headings in the language of the CV", () => {
    expect(buildModel(longCv).sections[0].heading).toBe("Professional Summary");
    expect(buildModel(shortCv).sections[0].heading).toBe("Perfil profesional");
  });
});

describe("fileName", () => {
  const named = (name: string) => ({ ...shortCv, person: { ...shortCv.person, name } });
  it("is safe on any system", () => {
    expect(fileName(shortCv, "pdf")).toBe("CV-Inigo-Pena-Aguero.pdf");
    expect(fileName({ ...shortCv, lang: "en" }, "pdf")).toBe("Resume-Inigo-Pena-Aguero.pdf");
    expect(fileName(named("../a\\b:c"), "docx")).toBe("CV-a-b-c.docx");
    expect(fileName(named("  "), "pdf")).toBe("CV.pdf");
    expect(fileName(named("王小明"), "pdf")).toBe("CV-王小明.pdf");
  });
});

describe("accents", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const c = parseInt(hex.slice(at, at + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
  };

  it.each(cvAccents)("%s reads well on white", (color) => {
    expect(contrast(color, "#ffffff")).toBeGreaterThan(7);
  });

  it.each(cvStyles)("%s uses the accent only when it says so", async (style) => {
    const xml = async (color: (typeof cvAccents)[number]) => {
      const bytes = new Uint8Array(await (await cvToDocx(shortCv, style, color)).arrayBuffer());
      const parts = listZip(bytes).filter((e) => /^word\/(document|styles|numbering)\.xml$/.test(e.name));
      return (await Promise.all(parts.map((e) => readZipText(bytes, e)))).join("").toLowerCase();
    };
    expect((await xml(cvAccents[1])).includes(cvAccents[1].slice(1))).toBe(usesAccent(style));
    await keep(await renderPdf(shortCv, style, cvAccents[1], fonts), `accent-${style}.pdf`);
  });
});
