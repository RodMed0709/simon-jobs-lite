import { ImportError, MAX_FILE_BYTES, MAX_TEXT_CHARS } from "./errors";
import { normalizeText } from "./normalize";

export { ImportError, MAX_FILE_BYTES, MAX_TEXT_CHARS };
export type { ImportErrorCode } from "./errors";

/** A scanned page still carries a stray character or two, so "no text" is a low count, not zero. */
const MIN_LETTERS = 20;

type FileKind = "pdf" | "zip" | "ole";

/** Decides by content: the name and the MIME type of a file prove nothing. */
function detectKind(bytes: Uint8Array): FileKind | null {
  const at = (offset: number, signature: number[]) => signature.every((byte, i) => bytes[offset + i] === byte);
  if (at(0, [0x50, 0x4b, 0x03, 0x04])) return "zip";
  if (at(0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "ole";
  // Readers accept a PDF whose header sits anywhere in the first kilobyte.
  const limit = Math.min(bytes.length - 4, 1024);
  for (let i = 0; i < limit; i++) if (at(i, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf";
  return null;
}

/** Reads the text of a PDF or DOCX in the browser. The file never leaves the device. */
export async function extractText(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new ImportError("too_large");
  if (file.size === 0) throw new ImportError("corrupt");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectKind(bytes);

  let raw: string;
  if (kind === "pdf") raw = await (await import("./pdf")).readPdf(bytes);
  else if (kind === "zip") raw = await (await import("./docx")).readDocx(bytes);
  else if (kind === "ole") throw new ImportError((await import("./docx")).isEncryptedOffice(bytes) ? "encrypted" : "unsupported");
  else throw new ImportError("unsupported");

  const text = normalizeText(raw);
  if ((text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < MIN_LETTERS) throw new ImportError("no_text");
  if (text.length > MAX_TEXT_CHARS) throw new ImportError("too_long");
  return text;
}
