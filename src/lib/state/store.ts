/** The open CV: every change to it goes through here, is checked, can be undone and is saved in the browser. */

import { onlyTranslated } from "./translated";
import { track } from "../analytics";
import type { Flag } from "../cv/contracts";
import { cvSchema, emptyCv, type Cv, type Lang, type SectionRef } from "../cv/schema";
import { applyOperations } from "../cv/operations";
import type { Operation } from "../cv/proposal";
import { isFixed } from "../cv/sections";
import { itemsOf, sectionOfItem, shown, withItems } from "../cv/structure";
import type { CvAccent, CvStyle } from "../export/styles";
import type { ChatMessage } from "./chat";
import { blankEntry, blankItem, DOC_KEY, newDoc, newId, parseDoc, type Doc } from "./doc";
import { changedBlocks, getAt, relocate, removeFact, removeIndex, setAt, swap, typedText } from "./paths";

/** What Undo and Redo bring back: what the CV says and how it looks. */
export type Step = Pick<Doc, "cv" | "style" | "accent">;

export type State = {
  /** "loading" only while rendering on the server and hydrating. */
  status: "loading" | "empty" | "ready";
  doc: Doc | null;
  past: Step[];
  future: Step[];
  /** Blocks touched by the last accepted proposal, undo or redo. */
  changed: string[];
  /** The CV before that change, to tell which words are new. Null when nothing is marked. */
  before: Cv | null;
  saving: "ok" | "failed";
  /** Set while the last step was the person deleting something: the page offers to undo it. */
  removed: string | null;
  /** That last step hid a section instead of deleting something. */
  hid: boolean;
  /** Goes up when another tab saved, so the chat starts from what that tab left. */
  synced: number;
  /** Something was stored but could not be read. */
  unreadable: boolean;
};

const HISTORY = 100;
const stepOf = ({ cv, style, accent }: Doc): Step => ({ cv, style, accent });

const loading: State = {
  status: "loading",
  doc: null,
  past: [],
  future: [],
  changed: [],
  before: null,
  saving: "ok",
  removed: null,
  hid: false,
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
  function setCv(cv: Cv, options: { said?: string; quiet?: boolean; highlight?: boolean; removed?: boolean; hid?: boolean } = {}): boolean {
    const { doc, past } = get();
    if (!doc || cv === doc.cv || !cvSchema.safeParse(cv).success) return false;
    const maker = options.quiet && madeBy.get(doc.cv);
    if (maker) madeBy.set(cv, maker);
    const sources = options.said ? { ...doc.sources, said: [...doc.sources.said, options.said] } : doc.sources;
    update({
      doc: { ...doc, cv, sources },
      changed: options.highlight ? changedBlocks(doc.cv, cv) : [],
      before: options.highlight ? doc.cv : null,
      removed: options.removed || options.hid ? newId() : null,
      hid: Boolean(options.hid),
      ...(options.quiet ? {} : { past: [...past, stepOf(doc)].slice(-HISTORY), future: [] }),
    });
    return true;
  }

  function travel(from: "past" | "future") {
    const { doc, past, future } = get();
    const target = from === "past" ? past.at(-1) : future[0];
    if (!doc || !target) return;
    // A step that only changed the look says nothing about a proposal.
    const id = target.cv === doc.cv ? undefined : madeBy.get(from === "past" ? doc.cv : target.cv);
    const others = doc.undone.filter((other) => other !== id);
    // Going back from a translation changes every word: marking them all says nothing.
    const translated = doc.cv.lang !== target.cv.lang;
    update({
      doc: { ...doc, ...target, undone: id && from === "past" ? [...others, id] : others },
      changed: translated ? [] : changedBlocks(doc.cv, target.cv),
      before: translated ? null : doc.cv,
      removed: null,
      past: from === "past" ? past.slice(0, -1) : [...past, stepOf(doc)],
      future: from === "past" ? [stepOf(doc), ...future] : future.slice(1),
    });
  }

  /** The buttons of the page use the operations of the proposals. False when it does not fit. */
  function apply(op: Operation, options: Parameters<typeof setCv>[1] = {}): boolean {
    const { doc } = get();
    if (!doc) return false;
    try {
      const next = applyOperations(doc.cv, [op]);
      return JSON.stringify(next) !== JSON.stringify(doc.cv) && setCv(next, options);
    } catch {
      return false;
    }
  }

  const patchDoc = (patch: Partial<Doc>) => {
    const { doc } = get();
    if (doc) update({ doc: { ...doc, ...patch } });
  };

  /** A step of its own: without it, Undo after changing the style took back what came before, such as a translation. */
  function setLook(look: Partial<Pick<Doc, "style" | "accent">>) {
    const { doc, past } = get();
    if (!doc || Object.entries(look).every(([key, value]) => doc[key as "style" | "accent"] === value)) return;
    update({ doc: { ...doc, ...look }, past: [...past, stepOf(doc)].slice(-HISTORY), future: [], removed: null });
  }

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
      track("cv_start", { start: doc.origin });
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
    addItem(section: Exclude<SectionRef, "summary">): string | null {
      const { doc } = get();
      if (!doc) return null;
      const id = newId();
      const item = { id, ...(isFixed(section) ? blankItem[section]() : blankEntry()) };
      const list = itemsOf(doc.cv, section);
      // Work and studies read newest first.
      const items = section === "experience" || section === "education" ? [item, ...list] : [...list, item];
      return setCv(shown(withItems(doc.cv, section, items), section)) ? id : null;
    },
    /** `list` is where the item is, e.g. "experience" or "custom.<id>.entries". */
    removeItem(list: string, id: string) {
      const { doc } = get();
      const items = doc && getAt(doc.cv, list);
      if (doc && Array.isArray(items)) setCv(setAt(doc.cv, list, items.filter((item) => item.id !== id)), { removed: true });
    },
    /** Moves an item one place; false when it is already at the end. */
    moveItem(list: string, id: string, step: 1 | -1): boolean {
      const { doc } = get();
      const items = doc && getAt(doc.cv, list);
      if (!doc || !Array.isArray(items)) return false;
      const next = swap(items, items.findIndex((item) => item.id === id), step);
      return next !== items && setCv(setAt(doc.cv, list, next));
    },
    /** To another section, with everything it says. */
    moveItemTo: (id: string, section: SectionRef) => apply({ op: "moveItem", id, section }, { highlight: true }),
    /** `to` is another item, or a section of the person's own. */
    moveBulletTo: (from: string, text: string, to: string) => apply({ op: "moveBullet", from, text, to }, { highlight: true }),
    /** Without a title it is up to the person to write one. Returns the section and its first, blank entry. */
    addSection(title: string): { section: string; entry: string } | null {
      const { doc } = get();
      if (!doc) return null;
      const [section, entry] = [newId(), newId()];
      const custom = [...doc.cv.custom, { id: section, title, entries: [{ id: entry, ...blankEntry() }] }];
      return setCv(shown({ ...doc.cv, custom }, `custom.${section}`)) ? { section: `custom.${section}`, entry } : null;
    },
    /** Drops an item before the one at `index`, counted before the move, in its own section or in another. */
    dropItem(id: string, section: SectionRef, index: number): boolean {
      const { doc } = get();
      const from = doc && sectionOfItem(doc.cv, id);
      if (!doc || !from) return false;
      try {
        const cv = from === section ? doc.cv : applyOperations(doc.cv, [{ op: "moveItem", id, section }]);
        const items = itemsOf(cv, section);
        const next = relocate(items, items.findIndex((item) => item.id === id), index);
        return (from !== section || next !== items) && setCv(withItems(cv, section, next));
      } catch {
        return false;
      }
    },
    /** The same for a line. `from` and `to` are lists, e.g. "experience.<id>.bullets". */
    dropLine(from: string, at: number, to: string, index: number): boolean {
      const { doc } = get();
      const [lines, target] = doc ? [getAt(doc.cv, from), getAt(doc.cv, to)] : [];
      if (!doc || !Array.isArray(lines) || !Array.isArray(target) || lines[at] === undefined) return false;
      if (from === to) {
        const next = relocate(lines, at, index);
        return next !== lines && setCv(setAt(doc.cv, from, next));
      }
      return setCv(setAt(removeIndex(doc.cv, `${from}.${at}`), to, [...target.slice(0, index), lines[at], ...target.slice(index)]));
    },
    renameSection(section: SectionRef, title: string) {
      apply({ op: "renameSection", section, title }, { said: title });
    },
    hideSection: (section: SectionRef) => apply({ op: "hideSection", section }, { hid: true }),
    removeSection: (section: SectionRef) => apply({ op: "removeSection", section }, { removed: true }),
    /** The same for a line, e.g. "experience.<id>.bullets.2". */
    moveLine(path: string, step: 1 | -1): boolean {
      const { doc } = get();
      const cut = path.lastIndexOf(".");
      const list = doc && getAt(doc.cv, path.slice(0, cut));
      if (!doc || !Array.isArray(list)) return false;
      const next = swap(list, Number(path.slice(cut + 1)), step);
      return next !== list && setCv(setAt(doc.cv, path.slice(0, cut), next));
    },
    showSection(section: SectionRef) {
      const { doc } = get();
      if (doc) setCv(shown(doc.cv, section));
    },
    /** Adds a blank line to a plain list ("experience.<id>.bullets") right after `after`. */
    addLine(path: string, after: number): boolean {
      const { doc } = get();
      const list = doc && getAt(doc.cv, path);
      if (!doc || !Array.isArray(list)) return false;
      return setCv(setAt(doc.cv, path, [...list.slice(0, after + 1), "", ...list.slice(after + 1)]), { quiet: true });
    },
    /** How many lines a plain list has right now. */
    linesAt(path: string): number {
      const { doc } = get();
      const list = doc && getAt(doc.cv, path);
      return Array.isArray(list) ? list.length : 0;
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
    setOrder(sectionOrder: SectionRef[]) {
      const { doc } = get();
      if (doc) setCv({ ...doc.cv, sectionOrder });
    },
    setStyle: (style: CvStyle) => setLook({ style }),
    setAccent: (accent: CvAccent) => setLook({ accent }),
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
      setCv(cv);
      patchDoc({ sources: { ...doc.sources, confirmed } });
    },
    clearChanged() {
      if (get().changed.length > 0) update({ changed: [], before: null });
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
