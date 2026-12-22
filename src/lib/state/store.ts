import { z } from "zod";
import type { Flag, Sources } from "../cv/contracts";
import { cvAccents, cvStyles, type CvAccent, type CvStyle } from "../export/styles";
import { cvSchema, emptyCv, langSchema, type Cv, type Lang, type SectionKey } from "../cv/schema";
import { dropBroken, type ChatMessage } from "./chat";
import { changedBlocks, getAt, removeFact, removeIndex, setAt, typedText, type ListSection } from "./paths";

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
};

export type State = {
  /** "loading" only while rendering on the server and hydrating. */
  status: "loading" | "empty" | "ready";
  doc: Doc | null;
  past: Cv[];
  future: Cv[];
  /** Blocks touched by the last accepted proposal, undo or redo. */
  changed: string[];
  saving: "ok" | "failed";
  /** Something was stored but could not be read. */
  unreadable: boolean;
};

export const DOC_KEY = "simon-lite:doc";
export const LANG_KEY = "simon-lite:lang";
const HISTORY = 100;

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
  style: z.enum(cvStyles).catch("classic"),
  accent: z.enum(cvAccents).catch(cvAccents[0]),
  messages: z.array(messageShape).catch([]),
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
    style: init.style ?? "classic",
    accent: cvAccents[0],
    messages: init.messages ?? [],
  };
}

const blankItem: { [K in ListSection]: () => Omit<Cv[K][number], "id"> } = {
  experience: () => ({ role: "", company: "", location: "", start: "", end: "", bullets: [] }),
  education: () => ({ degree: "", school: "", start: "", end: "", details: "" }),
  certifications: () => ({ name: "", issuer: "", date: "" }),
  skills: () => ({ label: "", items: [] }),
  languages: () => ({ name: "", level: "" }),
};

const loading: State = {
  status: "loading",
  doc: null,
  past: [],
  future: [],
  changed: [],
  saving: "ok",
  unreadable: false,
};

export function createStore(storage: () => Storage | null) {
  let state = loading;
  let loaded = false;
  const listeners = new Set<() => void>();

  const read = (key: string) => {
    try {
      return storage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };

  function write(doc: Doc): State["saving"] {
    try {
      const target = storage();
      if (!target) return "failed";
      try {
        target.setItem(DOC_KEY, JSON.stringify(doc));
      } catch {
        // Full: the CV matters more than the conversation.
        target.setItem(DOC_KEY, JSON.stringify({ ...doc, messages: [] }));
      }
      return "ok";
    } catch {
      return "failed";
    }
  }

  function update(next: Partial<State>) {
    state = { ...state, ...next };
    if (next.doc) state = { ...state, saving: write(next.doc) };
    listeners.forEach((listener) => listener());
  }

  function get(): State {
    if (!loaded) {
      loaded = true;
      const raw = read(DOC_KEY);
      const doc = raw === null ? null : parseDoc(raw);
      state = { ...loading, status: doc ? "ready" : "empty", doc, unreadable: raw !== null && !doc };
    }
    return state;
  }

  /** `quiet` changes are not a step to undo, e.g. the blank row someone is about to fill in. */
  function setCv(cv: Cv, options: { said?: string; quiet?: boolean; highlight?: boolean } = {}): boolean {
    const { doc, past } = get();
    if (!doc || cv === doc.cv || !cvSchema.safeParse(cv).success) return false;
    const sources = options.said ? { ...doc.sources, said: [...doc.sources.said, options.said] } : doc.sources;
    update({
      doc: { ...doc, cv, sources },
      changed: options.highlight ? changedBlocks(doc.cv, cv) : [],
      ...(options.quiet ? {} : { past: [...past, doc.cv].slice(-HISTORY), future: [] }),
    });
    return true;
  }

  function travel(from: "past" | "future") {
    const { doc, past, future } = get();
    const target = from === "past" ? past.at(-1) : future[0];
    if (!doc || !target) return;
    update({
      doc: { ...doc, cv: target },
      changed: changedBlocks(doc.cv, target),
      past: from === "past" ? past.slice(0, -1) : [...past, doc.cv],
      future: from === "past" ? [doc.cv, ...future] : future.slice(1),
    });
  }

  const patchDoc = (patch: Partial<Doc>) => {
    const { doc } = get();
    if (doc) update({ doc: { ...doc, ...patch } });
  };

  return {
    get,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open(doc: Doc) {
      get();
      update({ ...loading, status: "ready", doc });
    },
    /** Leaves nothing behind in this browser except the interface language. */
    erase() {
      get();
      try {
        storage()?.removeItem(DOC_KEY);
      } catch {}
      update({ ...loading, status: "empty" });
    },
    /** The person typed this value on the page. */
    edit(path: string, value: string | string[]) {
      const { doc } = get();
      if (!doc) return;
      const before = getAt(doc.cv, path);
      if (before === undefined || JSON.stringify(before) === JSON.stringify(value)) return;
      const said =
        typeof value === "string"
          ? typedText(path, typeof before === "string" ? before : "", value)
          : value.filter((v) => !(before as string[]).includes(v)).join(", ");
      setCv(setAt(doc.cv, path, value), { said });
    },
    /** Returns the id of the new item so the page can focus it. */
    addItem(section: ListSection): string | null {
      const { doc } = get();
      if (!doc) return null;
      const id = newId();
      const item = { id, ...blankItem[section]() };
      const list = doc.cv[section] as { id: string }[];
      // Work and studies read newest first.
      const items = section === "experience" || section === "education" ? [item, ...list] : [...list, item];
      const sectionOrder = doc.cv.sectionOrder.includes(section) ? doc.cv.sectionOrder : [...doc.cv.sectionOrder, section];
      return setCv({ ...doc.cv, [section]: items, sectionOrder }) ? id : null;
    },
    removeItem(section: ListSection, id: string) {
      const { doc } = get();
      if (doc) setCv({ ...doc.cv, [section]: (doc.cv[section] as { id: string }[]).filter((item) => item.id !== id) });
    },
    showSection(section: SectionKey) {
      const { doc } = get();
      if (doc && !doc.cv.sectionOrder.includes(section)) {
        setCv({ ...doc.cv, sectionOrder: [...doc.cv.sectionOrder, section] });
      }
    },
    /** Adds a blank line to a plain list ("experience.<id>.bullets") right after `after`. */
    addLine(path: string, after: number): boolean {
      const { doc } = get();
      const list = doc && getAt(doc.cv, path);
      if (!doc || !Array.isArray(list)) return false;
      return setCv(setAt(doc.cv, path, [...list.slice(0, after + 1), "", ...list.slice(after + 1)]), { quiet: true });
    },
    removeLine(path: string) {
      const { doc } = get();
      if (doc) setCv(removeIndex(doc.cv, path), { quiet: getAt(doc.cv, path) === "" });
    },
    /** `change` is applyOperations bound to the proposal; it throws when it no longer fits. */
    accept(change: (cv: Cv) => Cv) {
      const { doc } = get();
      if (!doc) return;
      const next = change(doc.cv);
      if (!setCv(next, { highlight: true }) && JSON.stringify(next) !== JSON.stringify(doc.cv)) {
        throw new Error("The result is not a valid CV");
      }
    },
    undo: () => travel("past"),
    redo: () => travel("future"),
    confirm(flag: Flag) {
      const { doc } = get();
      if (doc) patchDoc({ sources: { ...doc.sources, confirmed: [...doc.sources.confirmed, flag.value] } });
    },
    discard(flag: Flag) {
      const { doc } = get();
      if (doc) setCv(removeFact(doc.cv, flag.path, flag.value));
    },
    say(text: string) {
      const { doc } = get();
      if (doc) patchDoc({ sources: { ...doc.sources, said: [...doc.sources.said, text] } });
    },
    setOrder(sectionOrder: SectionKey[]) {
      const { doc } = get();
      if (doc) setCv({ ...doc.cv, sectionOrder });
    },
    setStyle: (style: CvStyle) => patchDoc({ style }),
    setAccent: (accent: CvAccent) => patchDoc({ accent }),
    /** Ignored when another CV was opened while the answer was on its way. */
    setMessages(docId: string, messages: ChatMessage[]) {
      const { doc } = get();
      if (doc?.id === docId && doc.messages !== messages) patchDoc({ messages });
    },
    setCvLang(lang: Lang) {
      const { doc } = get();
      if (doc) setCv({ ...doc.cv, lang });
    },
    replaceCv: (cv: Cv) => setCv(cv, { highlight: true }),
    clearChanged() {
      if (get().changed.length > 0) update({ changed: [] });
    },
    dismissUnreadable: () => update({ unreadable: false }),
  };
}
export type Store = ReturnType<typeof createStore>;

export const loadingState = loading;

export const store = createStore(() => (typeof window === "undefined" ? null : window.localStorage));

export function openScratch(target: Store, lang: Lang) {
  target.open(newDoc({ origin: "scratch", cv: emptyCv(lang) }));
}

// Interface language: the saved choice, or the browser's.
const langListeners = new Set<() => void>();
let chosen: Lang | null = null;

export const uiLang = {
  get(): Lang {
    if (chosen) return chosen;
    let saved: unknown = null;
    try {
      saved = window.localStorage.getItem(LANG_KEY);
    } catch {}
    const parsed = langSchema.safeParse(saved);
    chosen = parsed.success ? parsed.data : navigator.language?.toLowerCase().startsWith("es") ? "es" : "en";
    return chosen;
  },
  set(lang: Lang) {
    chosen = lang;
    try {
      window.localStorage.setItem(LANG_KEY, lang);
    } catch {}
    langListeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    langListeners.add(listener);
    return () => {
      langListeners.delete(listener);
    };
  },
};

