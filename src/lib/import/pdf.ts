import { getDocumentProxy } from "unpdf";
import { ImportError, MAX_TEXT_CHARS } from "./errors";
import { layoutPage, type PdfTextItem } from "./pdf-layout";

const MAX_PAGES = 100;
type PDFDocumentProxy = Awaited<ReturnType<typeof getDocumentProxy>>;
type PDFPageProxy = Awaited<ReturnType<PDFDocumentProxy["getPage"]>>;

export async function readPdf(bytes: Uint8Array): Promise<string> {
  let doc: PDFDocumentProxy | undefined;
  try {
    // PDF.js takes ownership of the buffer it receives, so it gets a copy.
    doc = await getDocumentProxy(bytes.slice(), { verbosity: 0 });
    const pages: string[] = [];
    let length = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      if (n > MAX_PAGES || length > MAX_TEXT_CHARS * 2) throw new ImportError("too_long");
      const page = await doc.getPage(n);
      const text = layoutPage(await readItems(page));
      pages.push(text, ...hiddenLinks(await page.getAnnotations(), text));
      length += text.length;
      page.cleanup();
    }
    return pages.join("\n");
  } catch (error) {
    if (error instanceof ImportError) throw error;
    const encrypted = error instanceof Error && error.name === "PasswordException";
    throw new ImportError(encrypted ? "encrypted" : "corrupt", { cause: error });
  } finally {
    await doc?.loadingTask.destroy().catch(() => undefined);
  }
}

/** Page by page is not enough: a small file can hold one page with millions of letters, so it stops while reading. */
async function readItems(page: PDFPageProxy): Promise<PdfTextItem[]> {
  const reader = (page.streamTextContent() as ReadableStream<{ items: object[] }>).getReader();
  const items: PdfTextItem[] = [];
  let length = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    for (const item of part.value.items as PdfTextItem[]) {
      if (!("str" in item)) continue;
      items.push(item);
      length += item.str.length;
    }
    if (length > MAX_TEXT_CHARS * 2) {
      await reader.cancel(new Error("too long")).catch(() => {});
      throw new ImportError("too_long");
    }
  }
  return items;
}

/** A CV often shows the word "LinkedIn" and keeps the address in the link. */
function hiddenLinks(annotations: { subtype?: string; url?: string }[], text: string): string[] {
  const bare = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").toLowerCase();
  const visible = text.replace(/\s+/g, "").toLowerCase();
  const urls = annotations
    .filter((a) => a.subtype === "Link" && a.url && /^https?:\/\//i.test(a.url))
    .map((a) => a.url as string)
    .filter((url) => !visible.includes(bare(url)));
  return [...new Set(urls)].slice(0, 20);
}
