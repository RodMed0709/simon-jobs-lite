import { Document, Page, Rect, Svg, Text, View, pdf } from "@react-pdf/renderer";
import { Document as WordDocument, ExternalHyperlink, Header, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from "docx";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { ImportError, MAX_FILE_BYTES, extractText, type ImportErrorCode } from "./index";
import { layoutPage, type PdfTextItem } from "./pdf-layout";

type Doc = Parameters<typeof pdf>[0];
const pdfFile = async (doc: ReactElement, name = "cv.pdf") => new File([await pdf(doc as Doc).toBlob()], name);
const wordFile = async (children: (Paragraph | Table)[], header?: string) =>
  new File(
    [
      await Packer.toBlob(
        new WordDocument({
          sections: [{ headers: header ? { default: new Header({ children: [new Paragraph(header)] }) } : undefined, children }],
        }),
      ),
    ],
    "cv.docx",
  );

async function expectCode(file: File | Promise<File>, code: ImportErrorCode) {
  const error = await extractText(await file).then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ImportError);
  expect((error as ImportError).code).toBe(code);
}

const filler = "Texto suficiente para contar como un documento con letras.";

describe("PDF", () => {
  it("reads one column at a time and keeps the line breaks", async () => {
    const column = (prefix: string, count: number, size: number) => (
      <View style={{ width: "45%" }}>
        {Array.from({ length: count }, (_, i) => <Text key={i} style={{ fontSize: size }}>{`${prefix} ${i + 1}`}</Text>)}
      </View>
    );
    const text = await extractText(await pdfFile(
      <Document>
        <Page style={{ padding: 40 }}>
          <Text style={{ fontSize: 14 }}>Ana López, diseñadora industrial en el centro de la ciudad</Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {column("Habilidad", 6, 10)}
            {column("Logro de la columna derecha", 8, 13)}
          </View>
        </Page>
      </Document>,
    ));
    const range = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix} ${i + 1}`);
    expect(text.split("\n").filter(Boolean)).toEqual([
      "Ana López, diseñadora industrial en el centro de la ciudad",
      ...range("Habilidad", 6),
      ...range("Logro de la columna derecha", 8),
    ]);
  });

  it("finds a PDF by its content, whatever the name", async () => {
    const doc = <Document><Page><Text>{filler}</Text></Page></Document>;
    expect(await extractText(await pdfFile(doc, "cv.docx"))).toBe(filler);
  });

  it("reports what it cannot read", async () => {
    await expectCode(pdfFile(<Document><Page><Svg><Rect width="90" height="90" fill="#333" /></Svg></Page></Document>), "no_text");
    await expectCode(pdfFile(<Document userPassword="x" ownerPassword="y"><Page><Text>{filler}</Text></Page></Document>), "encrypted");
    await expectCode(new File(["%PDF-1.7\nnothing useful here"], "cv.pdf"), "corrupt");
    const long = Array.from({ length: 800 }, (_, i) => <Text key={i}>{filler}</Text>);
    await expectCode(pdfFile(<Document><Page>{long}</Page></Document>), "too_long");
  }, 20_000);
});

describe("page layout", () => {
  const item = (str: string, x: number, y: number, width = str.length * 5): PdfTextItem => ({
    str, width, height: 10, transform: [10, 0, 0, 10, x, y],
  });

  it("keeps dates on the right with their line, even when the file stores them last", () => {
    const rows = [700, 650, 600, 550, 500];
    const items = [
      ...rows.flatMap((y, i) => [item(`Puesto ${i}`, 50, y), item(`Empresa ${i} con nombre`, 50, y - 14), item(`Tarea ${i}`, 50, y - 28)]),
      ...rows.map((y, i) => item(`201${i}`, 500, y)),
    ];
    expect(layoutPage(items)).toContain("Puesto 3  2013\nEmpresa 3 con nombre\nTarea 3");
  });

  it("joins the pieces of a word and spaces out separate words", () => {
    expect(layoutPage([item("Dise", 50, 700, 20), item("ño", 70, 700, 10), item("web", 84, 700)])).toBe("Diseño web");
  });
});

describe("DOCX", () => {
  it("reads header, line breaks, bullets, tables and hidden links", async () => {
    const cell = (text: string) => new TableCell({ children: [new Paragraph(text)] });
    const text = await extractText(await wordFile(
      [
        new Paragraph({ children: [new TextRun("Línea uno"), new TextRun({ text: "Línea dos", break: 1 })] }),
        new Paragraph({ text: "Viñeta & más <cosas>", bullet: { level: 0 } }),
        new Table({ rows: [new TableRow({ children: [cell("Celda A"), cell("Celda B")] })] }),
        new Paragraph({ children: [new ExternalHyperlink({ link: "https://linkedin.com/in/ana", children: [new TextRun("LinkedIn")] })] }),
      ],
      "Ana Peña | ana@example.com",
    ));
    expect(text.split("\n").filter(Boolean)).toEqual([
      "Ana Peña | ana@example.com",
      "Línea uno", "Línea dos",
      "• Viñeta & más <cosas>",
      "Celda A", "Celda B",
      "LinkedIn (https://linkedin.com/in/ana)",
    ]);
  });

  it("reports what it cannot read", async () => {
    await expectCode(wordFile([new Paragraph("")]), "no_text");
    await expectCode(wordFile([new Paragraph("palabra ".repeat(6000))]), "too_long");
    const whole = await (await wordFile([new Paragraph(filler)])).arrayBuffer();
    await expectCode(new File([whole.slice(0, whole.byteLength / 2)], "cv.docx"), "corrupt");
  });

  it("tells a protected DOCX from an old DOC", async () => {
    const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    const name = Array.from("EncryptedPackage").flatMap((c) => [c.charCodeAt(0), 0]);
    await expectCode(new File([new Uint8Array([...ole, ...name])], "cv.docx"), "encrypted");
    await expectCode(new File([new Uint8Array([...ole, 0, 0, 0, 0])], "cv.doc"), "unsupported");
  });
});

describe("other files", () => {
  it("rejects them by content and size", async () => {
    await expectCode(new File(["hola, esto es texto"], "cv.pdf"), "unsupported");
    await expectCode(new File([], "cv.pdf"), "corrupt");
    await expectCode(new File([new Uint8Array(MAX_FILE_BYTES + 1)], "cv.pdf"), "too_large");
    // A ZIP that is not a Word file: empty central directory.
    const zip = new Uint8Array(30);
    zip.set([0x50, 0x4b, 3, 4]);
    zip.set([0x50, 0x4b, 5, 6], 8);
    await expectCode(new File([zip], "cv.docx"), "unsupported");
  });
});
