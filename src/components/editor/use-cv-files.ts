import { useState } from "react";
import type { Dictionary } from "@/i18n";
import type { Lang } from "@/lib/cv/schema";
import { translateCv } from "@/lib/state/api";
import { failureOf, isLimit } from "@/lib/state/chat";
import type { Doc } from "@/lib/state/doc";
import { store } from "@/lib/state/store";
import { photoFor } from "@/lib/photo/file";
import { photoStore } from "@/lib/photo/store";

type Notice = { text: string; bad: boolean; offerWord?: boolean };

/** Translating the whole CV and downloading it, with the one notice both share. */
export function useCvFiles(doc: Doc, t: Dictionary, setTranslating: (value: boolean) => void, onDownloaded: () => void) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [preparing, setPreparing] = useState(false);

  async function translate(to: Lang) {
    const { cv } = doc;
    if (to === cv.lang) return;
    setNotice(null);
    const blank = Object.keys(cv.headings).length === 0 && !cv.summary && !cv.person.headline && [cv.experience, cv.education, cv.certifications, cv.skills, cv.languages, cv.custom].every((l) => l.length === 0);
    if (blank) return store.setCvLang(to);
    setTranslating(true);
    try {
      const { cv: translated, kept } = await translateCv({ cv, to });
      // Erased or replaced while the answer was on its way.
      if (store.get().doc?.id !== doc.id) return;
      store.applyTranslation(translated);
      setNotice({ text: kept > 0 ? `${t.sheet.translated} ${t.sheet.kept(kept)}` : t.sheet.translated, bad: false });
    } catch (error) {
      const failure = failureOf(error);
      setNotice({ text: `${t.apiErrors[failure]}${isLimit(failure) ? ` ${t.limitHelp}` : ""}`, bad: true });
    } finally {
      setTranslating(false);
    }
  }

  async function download(ext: "pdf" | "docx") {
    setNotice(null);
    setPreparing(true);
    const exporter = await import("@/lib/export").catch(() => null);
    try {
      if (!exporter) throw new Error("The exporter did not load");
      // Read again: the click that got here may have just saved a field.
      const { cv, style, accent } = store.get().doc!;
      const { cvToDocx, cvToPdf, fileName } = exporter;
      const kept = style === "photo" ? photoStore.get().photo : null;
      const photo = kept ? await photoFor(ext, kept) : undefined;
      const url = URL.createObjectURL(await (ext === "pdf" ? cvToPdf : cvToDocx)(cv, style, accent, photo));
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName(cv, ext);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      onDownloaded();
    } catch (error) {
      if (ext === "pdf" && exporter && error instanceof exporter.ExportError && error.code === "unsupported_characters") {
        setNotice({ text: t.sheet.unsupportedLetters([...error.characters].slice(0, 12).join(" ")), bad: true, offerWord: true });
      } else {
        setNotice({ text: t.sheet.downloadFailed, bad: true });
      }
    } finally {
      setPreparing(false);
    }
  }

  return { notice, dismissNotice: () => setNotice(null), preparing, translate, download };
}
