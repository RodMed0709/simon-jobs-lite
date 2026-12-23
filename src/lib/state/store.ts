/** The open CV: every change to it goes through here, is checked, can be undone and is saved in the browser. */

import { onlyTranslated } from "./translated";
import type { Flag } from "../cv/contracts";
import { cvSchema, emptyCv, type Cv, type Lang, type SectionKey } from "../cv/schema";
import type { CvAccent, CvStyle } from "../export/styles";
import type { ChatMessage } from "./chat";
import { blankItem, DOC_KEY, newDoc, newId, parseDoc, type Doc } from "./doc";
import { changedBlocks, getAt, removeFact, removeIndex, setAt, swap, typedText, type ListSection } from "./paths";

export type State = {
  /** "loading" only while rendering on the server and hydrating. */
  status: "loading" | "empty" | "ready";
  doc: Doc | null;
  past: Cv[];
  future: Cv[];
  /** Blocks touched by the last accepted proposal, undo or redo. */
  changed: string[];
  saving: "ok" | "failed";
  /** Set while the last step was the person deleting something: the page offers to undo it. */
  removed: string | null;
  /** Goes up when another tab saved, so the chat starts from what that tab left. */
  synced: number;
  /** Something was stored but could not be read. */
  unreadable: boolean;
};

const HISTORY = 100;

const loading: State = {
  status: "loading",
  doc: null,
  past: [],
  future: [],
  changed: [],
  saving: "ok",
  removed: null,
  synced: 0,
  unreadable: false,
};

export function createStore(storage: () => Storage | null) {
  let state = loading;
  let loaded = false;
  /** Which accepted proposal left the CV like this, so Undo and Redo can tell the talk. */
  const madeBy = new WeakMap<Cv, string>();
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
  function setCv(cv: Cv, options: { said?: string; quiet?: boolean; highlight?: boolean; removed?: boolean } = {}): boolean {
    const { doc, past } = get();
    if (!doc || cv === doc.cv || !cvSchema.safeParse(cv).success) return false;
    const maker = options.quiet && madeBy.get(doc.cv);
    if (maker) madeBy.set(cv, maker);
    const sources = options.said ? { ...doc.sources, said: [...doc.sources.said, options.said] } : doc.sources;
    update({
      doc: { ...doc, cv, sources },
      changed: options.highlight ? changedBlocks(doc.cv, cv) : [],
      removed: options.removed ? newId() : null,
      ...(options.quiet ? {} : { past: [...past, doc.cv].slice(-HISTORY), future: [] }),
    });
    return true;
  }

  function travel(from: "past" | "future") {
    const { doc, past, future } = get();
    const target = from === "past" ? past.at(-1) : future[0];
    if (!doc || !target) return;
    const id = madeBy.get(from === "past" ? doc.cv : target);
    const others = doc.undone.filter((other) => other !== id);
    update({
      doc: { ...doc, cv: target, undone: id && from === "past" ? [...others, id] : others },
      changed: changedBlocks(doc.cv, target),
      removed: null,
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
      setCv(setAt(doc.cv, path, value), { said, removed: value.length === 0 });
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
      if (doc) setCv({ ...doc.cv, [section]: (doc.cv[section] as { id: string }[]).filter((item) => item.id !== id) }, { removed: true });
    },
    /** Moves an item one place; false when it is already at the end. */
    moveItem(section: ListSection, id: string, step: 1 | -1): boolean {
      const { doc } = get();
      if (!doc) return false;
      const list = doc.cv[section] as { id: string }[];
      const next = swap(list, list.findIndex((item) => item.id === id), step);
      return next !== list && setCv(setAt(doc.cv, section, next));
    },
    /** The same for a line, e.g. "experience.<id>.bullets.2". */
    moveLine(path: string, step: 1 | -1): boolean {
      const { doc } = get();
      const cut = path.lastIndexOf(".");
      const list = doc && getAt(doc.cv, path.slice(0, cut));
      if (!doc || !Array.isArray(list)) return false;
      const next = swap(list, Number(path.slice(cut + 1)), step);
      return next !== list && setCv(setAt(doc.cv, path.slice(0, cut), next));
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
      if (!doc) return;
      const blank = getAt(doc.cv, path) === "";
      // A line emptied by hand was already announced; taking away its blank row must not silence that.
      setCv(removeIndex(doc.cv, path), { quiet: blank, removed: !blank || get().removed !== null });
    },
    /** `change` is applyOperations bound to the proposal; it throws when it no longer fits. */
    accept(change: (cv: Cv) => Cv, proposalId?: string) {
      const { doc } = get();
      if (!doc) return;
      const next = change(doc.cv);
      if (proposalId) madeBy.set(next, proposalId);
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
      if (doc) setCv(removeFact(doc.cv, flag.path, flag.value), { removed: true });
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
    /** The whole CV in the other language. Facts that were fine before do not become doubts by changing language. */
    applyTranslation(cv: Cv) {
      const { doc } = get();
      if (!doc) return;
      const confirmed = [...doc.sources.confirmed, ...onlyTranslated(doc.cv, cv, doc.sources)];
      setCv(cv, { highlight: true });
      patchDoc({ sources: { ...doc.sources, confirmed } });
    },
    clearChanged() {
      if (get().changed.length > 0) update({ changed: [] });
    },
    dismissRemoved() {
      if (get().removed) update({ removed: null });
    },
    dismissOmitted: (line?: string) => {
      const { doc } = get();
      if (doc) patchDoc({ omitted: line === undefined ? [] : doc.omitted.filter((other) => other !== line) });
    },
    /** Another tab saved: take its version, so this one does not write an old CV over it. */
    sync(raw: string | null) {
      const doc = raw === null ? null : parseDoc(raw);
      if (raw !== null && !doc) return;
      state = { ...loading, status: doc ? "ready" : "empty", doc, synced: state.synced + 1 };
      loaded = true;
      listeners.forEach((listener) => listener());
    },
    dismissUnreadable: () => update({ unreadable: false }),
  };
}
export type Store = ReturnType<typeof createStore>;

export const loadingState = loading;

export const store = createStore(() => (typeof window === "undefined" ? null : window.localStorage));

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    // `key` is null when the other tab cleared everything.
    if (event.key === DOC_KEY || event.key === null) store.sync(event.newValue);
  });
}

export function openScratch(target: Store, lang: Lang) {
  target.open(newDoc({ origin: "scratch", cv: emptyCv(lang) }));
}
