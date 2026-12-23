import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/i18n";
import type { Lang } from "@/lib/cv/schema";
import { accounts } from "@/lib/state/account";
import { importCv } from "@/lib/state/api";
import { failureOf } from "@/lib/state/chat";
import { newDoc, type Doc } from "@/lib/state/doc";

type ImportCode = keyof Dictionary["importErrors"];
type Problem = { kind: "file"; code: ImportCode } | { kind: "api"; code: keyof Dictionary["apiErrors"] };

/** Reads the file in this browser, has its text sorted into sections and hands over the new document. */
export function useImport(lang: Lang, t: Dictionary, onReady: (doc: Doc) => void) {
  const [stage, setStage] = useState<"idle" | "reading" | "sorting">("idle");
  const [problem, setProblem] = useState<Problem | null>(null);
  const request = useRef<AbortController | null>(null);

  const load = (file: File) =>
    read(async () => {
      const { extractText } = await import("@/lib/import");
      return extractText(file);
    });

  /** Gets the text, makes sure there is an account when one is needed, and has it sorted. */
  async function read(getText: () => Promise<string>) {
    const controller = new AbortController();
    request.current = controller;
    setProblem(null);
    setStage("reading");
    try {
      const text = await getText();
      if (controller.signal.aborted) return;
      const signedIn = await accounts.ensure({ kind: "file", text });
      if (controller.signal.aborted) return;
      if (!signedIn) {
        setProblem({ kind: "api", code: "needs_account" });
        return setStage("idle");
      }
      setStage("sorting");
      const cv = await importCv({ text, lang }, controller.signal);
      if (controller.signal.aborted) return;
      onReady(newDoc({ origin: "file", cv, file: text }));
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = (error as { code?: unknown }).code;
      const known = typeof code === "string" && code in t.importErrors;
      setProblem(known ? { kind: "file", code: code as ImportCode } : { kind: "api", code: failureOf(error) });
      setStage("idle");
    }
  }

  function cancel() {
    request.current?.abort();
    setStage("idle");
  }

  useEffect(() => () => request.current?.abort(), []);

  return { stage, busy: stage !== "idle", problem, load, loadText: (text: string) => read(async () => text), cancel };
}
