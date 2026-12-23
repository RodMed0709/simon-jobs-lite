/** The saved document: the CV with its sources, look and talk, and how it is read back from the browser. */

import { z } from "zod";
import type { Sources } from "../cv/contracts";
import { cvSchema, type Cv, type CustomEntry } from "../cv/schema";
import { cvAccents, cvStyles, DEFAULT_STYLE, type CvAccent, type CvStyle } from "../export/styles";
import { dropBroken, type ChatMessage } from "./chat";
import { omittedLines } from "./omitted";
import type { ListSection } from "./paths";

export type Origin = "file" | "scratch" | "sample";

export type Doc = {
  /** New for every CV opened, so the chat starts over with it. */
  id: string;
  origin: Origin;
  cv: Cv;
  sources: Sources;
  style: CvStyle;
  accent: CvAccent;
  messages: ChatMessage[];
  /** Ids of accepted proposals that Undo took back. */
  undone: string[];
  /** Lines of the file that are not in the CV, until the person has seen them. */
  omitted: string[];
};

export const DOC_KEY = "simon-lite:doc";
/** The green of the family. */
const DEFAULT_ACCENT: CvAccent = "#2b5a3a";

/** Styles that no longer exist, and the closest one for whoever saved a CV with them. */
const formerStyles = new Map<unknown, CvStyle>([
  ["classic", "harvard"],
  ["modern", "ats"],
  ["minimal", "ats"],
  ["editorial", "executive"],
  ["color", "executive"],
]);

const messageShape = z.looseObject({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.looseObject({ type: z.string() })),
});

const docShape = z.object({
  id: z.string().min(1),
  origin: z.enum(["file", "scratch", "sample"]).catch("file"),
  cv: cvSchema,
  sources: z
    .object({ file: z.string(), said: z.array(z.string()), confirmed: z.array(z.string()) })
    .catch({ file: "", said: [], confirmed: [] }),
  style: z.preprocess((style) => formerStyles.get(style) ?? style, z.enum(cvStyles)).catch(DEFAULT_STYLE),
  accent: z.enum(cvAccents).catch(cvAccents[0]),
  messages: z.array(messageShape).catch([]),
  undone: z.array(z.string()).catch([]),
  omitted: z.array(z.string()).catch([]),
});

export function parseDoc(raw: string): Doc | null {
  try {
    const parsed = docShape.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    return { ...parsed.data, messages: dropBroken(parsed.data.messages as unknown as ChatMessage[]) };
  } catch {
    return null;
  }
}

export function newId(): string {
  // randomUUID needs a secure context; phones on a local address do not have one.
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newDoc(init: { origin: Origin; cv: Cv; file?: string } & Partial<Pick<Doc, "messages" | "style" | "sources">>): Doc {
  return {
    id: newId(),
    origin: init.origin,
    cv: init.cv,
    sources: init.sources ?? { file: init.file ?? "", said: [], confirmed: [] },
    style: init.style ?? DEFAULT_STYLE,
    accent: DEFAULT_ACCENT,
    messages: init.messages ?? [],
    undone: [],
    omitted: init.file ? omittedLines(init.file, init.cv) : [],
  };
}

export const blankEntry = (): Omit<CustomEntry, "id"> => ({ title: "", subtitle: "", location: "", start: "", end: "", bullets: [] });

/** What the "add" buttons of the page put in each section. */
export const blankItem: { [K in ListSection]: () => Omit<Cv[K][number], "id"> } = {
  experience: () => ({ role: "", company: "", location: "", start: "", end: "", bullets: [] }),
  education: () => ({ degree: "", school: "", start: "", end: "", details: "" }),
  certifications: () => ({ name: "", issuer: "", date: "" }),
  skills: () => ({ label: "", items: [] }),
  languages: () => ({ name: "", level: "" }),
};
