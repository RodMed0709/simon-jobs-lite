/** Small files made to fill the memory or keep the page busy. Each one has to be read or refused in little time. */

import { deflateSync } from "node:zlib";
import { expect, it } from "vitest";
import { extractText, ImportError } from "./index";

const TEXT = "Texto suficiente para contar como un documento.";

async function outcome(bytes: Uint8Array): Promise<{ result: string; ms: number }> {
  const start = performance.now();
  const result = await extractText(new File([bytes as Uint8Array<ArrayBuffer>], "cv")).catch((error: unknown) => (error as ImportError).code);
  return { result, ms: performance.now() - start };
}

/** A ZIP with no checksums: nobody here looks at them. */
function zip(files: Record<string, string>): Uint8Array {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    // Zlib's own wrapping goes away: 2 bytes before and 4 after.
    const data = deflateSync(text).subarray(2, -4);
    const head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0);
    head.writeUInt16LE(8, 4);
    head.writeUInt32LE(data.length, 14);
    head.writeUInt32LE(Buffer.byteLength(text), 18);
    head.writeUInt16LE(name.length, 22);
    const entry = Buffer.concat([Buffer.from("PK\x03\x04"), head, Buffer.from(name), data]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    list.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\0"), head, tail, Buffer.from(name)]));
    parts.push(entry);
    at += entry.length;
  }
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06");
  end.writeUInt16LE(list.length, 8);
  end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(Buffer.concat(list).length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, ...list, end]);
}

const word = (text: string) => `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`;
const docx = (files: Record<string, string>, main = "word/document.xml") =>
  zip({
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    "_rels/.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${main}"/></Relationships>`,
    "word/document.xml": word(TEXT),
    ...files,
  });

function pdf(content: string): Uint8Array {
  const stream = deflateSync(content);
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 5 0 R/Resources<</Font<</F 4 0 R>>>>>>",
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ].map((body, i) => Buffer.from(`${i + 1} 0 obj\n${body}\nendobj\n`));
  const last = [Buffer.from(`5 0 obj\n<</Length ${stream.length}/Filter/FlateDecode>>stream\n`), stream, Buffer.from("\nendstream\nendobj\ntrailer<</Root 1 0 R>>\n%%EOF")];
  return Buffer.concat([Buffer.from("%PDF-1.7\n"), ...objects, ...last]);
}

it("a bomb is not unpacked, whatever it is called", async () => {
  expect((await outcome(docx({}))).result).toBe(TEXT);
  expect((await outcome(docx({ "word/media/photo.png": word("palabra ".repeat(6_000_000)) }, "word/media/photo.png"))).result).toBe("too_large");
}, 20_000);

it("a page header full of tags left open does not freeze the page", async () => {
  for (const tag of ["<", "<w:tab ", "<mc:Fallback>", "<w:instrText"]) {
    const { result, ms } = await outcome(docx({ "word/header1.xml": tag.repeat(150_000) }));
    expect(result.includes(TEXT) || result === "too_long", tag).toBe(true);
    expect(ms, tag).toBeLessThan(2000);
  }
}, 60_000);

it("still leaves out the fallback copies and field codes of a header", async () => {
  const header = '<w:p><mc:Fallback>dos veces</mc:Fallback><w:instrText xml:space="preserve">PAGE</w:instrText><w:t>Ana Ruiz</w:t></w:p>';
  expect((await outcome(docx({ "word/header1.xml": header }))).result).toBe(`Ana Ruiz\n\n${TEXT}`);
});

it("a page with millions of letters is left as soon as it is too long", async () => {
  expect((await outcome(pdf(`BT /F 9 Tf 1 0 0 1 10 10 Tm (${TEXT}) Tj ET`))).result).toBe(TEXT);
  const { result, ms } = await outcome(pdf("BT /F 9 Tf " + Array.from({ length: 700_000 }, (_, i) => `1 0 0 1 ${i % 550} ${(i * 13) % 780} Tm (a) Tj `).join("") + "ET"));
  expect(result).toBe("too_long");
  expect(ms).toBeLessThan(4000);
}, 60_000);
