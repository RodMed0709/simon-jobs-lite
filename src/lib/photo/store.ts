/**
 * The photo of the open CV. It lives apart from the CV on purpose: nothing that travels to the server is built from
 * here, and it does not take room from the CV in localStorage.
 */

import { store as docStore, type Store } from "../state/store";
import type { Photo } from "./file";

type Saved = { docId: string; photo: Photo };
/** One place for one photo. */
export type Shelf = { read: () => Promise<Saved | undefined>; write: (saved: Saved) => Promise<unknown>; clear: () => Promise<unknown> };

export type PhotoState = { photo: Photo | null; saving: "ok" | "failed" };
const NONE: PhotoState = { photo: null, saving: "ok" };

export function createPhotoStore(docs: Pick<Store, "get" | "subscribe">, shelf: Shelf, tell: () => void = () => {}) {
  let state = NONE;
  let docId: string | null = null;
  /** Goes up with every change, so an answer from the shelf that comes late is ignored. */
  let turn = 0;
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();

  function show(next: PhotoState) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  /** One at a time and in order: erasing right after saving leaves nothing. */
  function later<T>(job: () => Promise<T>): Promise<T | undefined> {
    const done = queue.then(job).catch(() => undefined);
    queue = done;
    return done;
  }

  function load() {
    const mine = ++turn;
    const wanted = docId;
    void later(async () => {
      const saved = await shelf.read();
      if (mine !== turn) return;
      if (saved && saved.docId === wanted) show({ photo: saved.photo, saving: "ok" });
      // The photo of a CV that is no longer open.
      else if (saved) await shelf.clear();
    });
  }

  function follow() {
    const next = docs.get().doc?.id ?? null;
    if (next === docId) return;
    docId = next;
    if (state !== NONE) show(NONE);
    // With no CV open, any photo on the shelf is left over.
    load();
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Starts looking after the photo of whatever CV is open. */
    start() {
      follow();
      return docs.subscribe(follow);
    },
    /** Another tab changed the photo. */
    reload() {
      show(NONE);
      load();
    },
    settled: () => queue,
    async set(photo: Photo) {
      if (!docId) return;
      const [mine, saved] = [++turn, { docId, photo }];
      show({ photo, saving: "ok" });
      const kept = await later(() => shelf.write(saved).then(() => true));
      if (kept) tell();
      else if (mine === turn) show({ photo, saving: "failed" });
    },
    async remove() {
      turn++;
      show(NONE);
      await later(shelf.clear);
      tell();
    },
  };
}

const [NAME, TABLE, KEY] = ["simon-lite", "photo", "open"];

function inTable<T>(mode: IDBTransactionMode, ask: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(NAME, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(TABLE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const base = opening.result;
      const work = base.transaction(TABLE, mode);
      const request = ask(work.objectStore(TABLE));
      // Done only when it is on disk: a full disk fails here and not in the request.
      work.oncomplete = () => {
        base.close();
        resolve(request.result);
      };
      work.onabort = () => {
        base.close();
        reject(work.error);
      };
    };
  });
}

const channel = typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel("simon-lite:photo") : null;

export const photoStore = createPhotoStore(
  docStore,
  {
    read: () => inTable<Saved | undefined>("readonly", (table) => table.get(KEY)),
    write: (saved) => inTable("readwrite", (table) => table.put(saved, KEY)),
    clear: () => inTable("readwrite", (table) => table.delete(KEY)),
  },
  () => channel?.postMessage("changed"),
);

if (typeof window !== "undefined") {
  photoStore.start();
  if (channel) channel.onmessage = () => photoStore.reload();
}
