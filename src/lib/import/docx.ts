import mammoth from "mammoth";
import { ImportError } from "./errors";
import { checkUnpackedSize, listZip, readZipText, type ZipEntry } from "./zip";

/** A small file can unpack into gigabytes. No real CV holds this much. */
const MAX_UNPACKED_BYTES = 40 * 1024 * 1024;

export async function readDocx(bytes: Uint8Array): Promise<string> {
  const entries = listZip(bytes);
  if (!entries.some((e) => /^word\/document\d*\.xml$/.test(e.name))) throw new ImportError("unsupported");
  if (entries.some((e) => e.encrypted)) throw new ImportError("encrypted");

  try {
    // Every entry, whatever its name: the file itself says which one is the document, and it may call it a picture.
    await checkUnpackedSize(bytes, entries, MAX_UNPACKED_BYTES);
    const arrayBuffer = bytes.slice().buffer;
    // The browser build reads `arrayBuffer`, the Node build (tests) reads `buffer`.
    const input = { arrayBuffer, buffer: arrayBuffer } as unknown as { arrayBuffer: ArrayBuffer };
    const { value } = await mammoth.convertToHtml(input, {
      convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
    });
    // mammoth skips page headers and footers, where many CVs keep the contact details.
    const headers = await readParts(bytes, entries, /^word\/header\d*\.xml$/);
    const footers = await readParts(bytes, entries, /^word\/footer\d*\.xml$/);
    return [...headers, htmlToText(value), ...footers].join("\n\n");
  } catch (cause) {
    if (cause instanceof ImportError) throw cause;
    throw new ImportError("corrupt", { cause });
  }
}

/** A password-protected DOCX is an OLE container with an "EncryptedPackage" stream (UTF-16 name). */
export function isEncryptedOffice(bytes: Uint8Array): boolean {
  const name = Array.from("EncryptedPackage", (c) => c.charCodeAt(0));
  for (let i = 0; i + name.length * 2 <= bytes.length; i += 2) {
    if (name.every((code, j) => bytes[i + j * 2] === code && bytes[i + j * 2 + 1] === 0)) return true;
  }
  return false;
}

async function readParts(bytes: Uint8Array, entries: ZipEntry[], name: RegExp): Promise<string[]> {
  const texts = await Promise.all(
    entries.filter((e) => name.test(e.name)).map(async (e) => wordXmlToText(await readZipText(bytes, e))),
  );
  // First-page, odd and even variants usually repeat the same text.
  return [...new Set(texts.filter(Boolean))];
}

/** Takes out every `open`...`close`. A pattern would search the whole text again for each one left open. */
function without(text: string, open: string, close: string): string {
  let kept = "";
  let at = 0;
  for (;;) {
    const start = text.indexOf(open, at);
    const end = start < 0 ? -1 : text.indexOf(close, start);
    if (end < 0) return kept + text.slice(at);
    kept += text.slice(at, start);
    at = end + close.length;
  }
}

function wordXmlToText(xml: string): string {
  const text = without(without(xml, "<mc:Fallback>", "</mc:Fallback>"), "<w:instrText", "</w:instrText>")
    .replace(/>\s+</g, "><")
    .replace(/<w:(tab|ptab)\b[^<>]*\/>/g, "  ")
    .replace(/<w:(br|cr)\b[^<>]*\/>|<\/w:p>/g, "\n")
    .replace(/<[^<>]+>/g, "");
  return decodeEntities(text).trim();
}

/** mammoth emits a small, fixed set of tags with escaped text, so this needs no HTML parser. */
function htmlToText(html: string): string {
  const text = html
    .replace(/<a\b[^>]*?href="(https?:[^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (_, url: string, label: string) => {
      const bare = url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
      return label.includes(bare) ? label : `${label} (${url})`;
    })
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<li>/g, "\n• ")
    .replace(/<\/(p|h[1-6]|li|tr|table|ul|ol)>/g, "\n")
    .replace(/<h[1-6]>/g, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(text);
}

function decodeEntities(text: string): string {
  const named: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", amp: "&" };
  return text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(lt|gt|quot|apos|nbsp|amp));/gi, (all, hex, dec, name) => {
    if (name) return named[name.toLowerCase()];
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
}
