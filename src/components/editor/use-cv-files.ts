import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Dictionary } from "@/i18n";
import { track } from "@/lib/analytics";
import type { Lang } from "@/lib/cv/schema";
import { accounts } from "@/lib/state/account";
import { translateCv } from "@/lib/state/api";
import { failureOf, isLimit } from "@/lib/state/chat";
import type { Doc } from "@/lib/state/doc";
import { isStillSample } from "@/lib/state/sample";
import { store } from "@/lib/state/store";
import { photoFor } from "@/lib/photo/file";
import { photoStore } from "@/lib/photo/store";

type Notice = {
  text: string;
  bad: boolean;
  offerWord?: boolean;
  /** The file just handed over, in case the browser stopped it: getting it again from here is not counted. */
  file?: { url: string; name: string };
  /** Tells about Simón Jobs. */
  next?: boolean;
};

type Options = {
  doc: Doc;
  t: Dictionary;
  setTranslating: (value: boolean) => void;
  onDownloaded: () => void;
  /** A download goes on after the page was closed: its notices have to be in view. */
  onResume: () => void;
};

/** Translating the whole CV and downloading it, with the one notice both share. */
export function useCvFiles({ doc, t, setTranslating, onDownloaded, onResume }: Options) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [preparing, setPreparing] = useState(false);
  /** This email has no downloads left. */
  const [spent, setSpent] = useState(false);
  /** Two quick clicks are one download. */
  const working = useRef(false);
  const lastUrl = useRef("");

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

  function limitReached() {
    track("download_limit");
    setSpent(true);
  }

  /** The sample goes out as it is. A resume of one's own needs an account, and is counted once the file exists. */
  async function download(ext: "pdf" | "docx") {
    if (working.current) return;
    working.current = true;
    URL.revokeObjectURL(lastUrl.current);
    setNotice(null);
    setPreparing(true);
    const exporter = await import("@/lib/export").catch(() => null);
    try {
      if (!exporter) throw new Error("The exporter did not load");
      // Read again: the click that got here may have just saved a field.
      const open = store.get().doc!;
      const { cv, style, accent } = open;
      const registering = accounts.get().on;
      const counted = registering && !isStillSample(open);
      if (counted) {
        await accounts.load();
        if (accounts.get().account?.downloadsLeft === 0) return limitReached();
      }
      const { cvToDocx, cvToPdf, fileName } = exporter;
      const kept = style === "photo" ? photoStore.get().photo : null;
      const photo = kept ? await photoFor(ext, kept) : undefined;
      const blob = await (ext === "pdf" ? cvToPdf : cvToDocx)(cv, style, accent, photo);
      if (counted) {
        const answer = await accounts.takeDownload({ ext, doc: open.id });
        if (answer === "closed") return;
        if (answer === "no_downloads") return limitReached();
        if (answer !== "ok") return setNotice({ text: t.account.errors[answer], bad: true });
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName(cv, ext);
      link.click();
      // A counted file stays at hand while its notice does.
      if (counted) lastUrl.current = url;
      else setTimeout(() => URL.revokeObjectURL(url), 60_000);
      if (registering) {
        const left = counted ? t.account.left(accounts.get().account?.downloadsLeft ?? 0) : "";
        setNotice({ text: left, bad: false, next: true, file: counted ? { url, name: link.download } : undefined });
      }
      track("download_done", { format: ext });
      onDownloaded();
    } catch (error) {
      if (ext === "pdf" && exporter && error instanceof exporter.ExportError && error.code === "unsupported_characters") {
        setNotice({ text: t.sheet.unsupportedLetters([...error.characters].slice(0, 12).join(" ")), bad: true, offerWord: true });
      } else {
        setNotice({ text: t.sheet.downloadFailed, bad: true });
      }
    } finally {
      working.current = false;
      setPreparing(false);
    }
  }

  /** The page was closed halfway through signing up, as phones do while one reads the code: go on from there. */
  const goOn = useEffectEvent(() => {
    const held = accounts.held();
    if (held?.doc !== doc.id) return;
    onResume();
    void download(held.ext);
  });
  useEffect(() => {
    const timer = setTimeout(() => goOn());
    return () => clearTimeout(timer);
  }, []);

  return { notice, dismissNotice: () => setNotice(null), preparing, spent, dismissSpent: () => setSpent(false), translate, download };
}
