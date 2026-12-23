import type { Cv } from "../cv/schema";
import type { ExportPhoto } from "./photo";
import { cvAccents, safeAccent, type CvStyle } from "./styles";

export { ExportError } from "./errors";
export type { ExportErrorCode } from "./errors";
export { cvAccents, cvStyles, usesAccent } from "./styles";
export type { CvAccent, CvStyle } from "./styles";
export type { ExportPhoto } from "./photo";

/** Letter-size PDF, made in the browser. The renderer and the fonts load on the first call. Throws ExportError. */
export async function cvToPdf(cv: Cv, style: CvStyle, accent: string = cvAccents[0], photo?: ExportPhoto): Promise<Blob> {
  const { renderPdf } = await import("./pdf");
  return renderPdf(cv, style, safeAccent(accent), new URL("/fonts/", window.location.origin).href, photo);
}

/** Letter-size Word document with real heading styles, made in the browser. */
export async function cvToDocx(cv: Cv, style: CvStyle, accent: string = cvAccents[0], photo?: ExportPhoto): Promise<Blob> {
  const { renderDocx } = await import("./docx");
  return renderDocx(cv, style, safeAccent(accent), photo);
}

/** "CV-Ana-Lopez.pdf", or "Resume-Ana-Lopez.pdf" in English. Plain letters where possible: some job portals reject accents in file names. */
export function fileName(cv: Cv, ext: "pdf" | "docx"): string {
  const name = cv.person.name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  const short = Array.from(name).slice(0, 60).join("").replace(/-+$/, "");
  const kind = cv.lang === "en" ? "Resume" : "CV";
  return short ? `${kind}-${short}.${ext}` : `${kind}.${ext}`;
}
