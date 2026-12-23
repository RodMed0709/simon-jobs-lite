import { describe, expect, it } from "vitest";
import { emptyCv, type Cv } from "../cv/schema";
import { applyOperations } from "../cv/operations";
import { findUnsupported } from "../verify";
import { sampleDoc } from "./sample";
import { DOC_KEY, newDoc, parseDoc } from "./doc";
import { createStore, openScratch } from "./store";

function memory(options: { max?: number; blocked?: boolean } = {}) {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => {
      if (options.blocked) throw new Error("SecurityError");
      return data.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      if (options.blocked || value.length > (options.max ?? Infinity)) throw new Error("QuotaExceededError");
      data.set(key, value);
    },
    removeItem: (key: string) => void data.delete(key),
  } as unknown as Storage;
  return { data, storage };
}

function cvWithJob(): Cv {
  const job = { id: "j1", role: "Desarrolladora web junior", company: "Tienda Uno", location: "", start: "2020", end: "2022", bullets: ["Subí ventas 40% en caja.", "Abrí la tienda."] };
  return { ...emptyCv("es"), experience: [job] };
}

function opened(cv = cvWithJob()) {
  const { data, storage } = memory();
  const store = createStore(() => storage);
  store.open(newDoc({ origin: "file", cv, file: "Cajera Tienda Uno 2020 2022" }));
  return { store, data, doc: () => store.get().doc! };
}

describe("saving and loading", () => {
  it("brings the CV back in a new session", () => {
    const { store, data } = opened();
    store.edit("person.name", "Ana");
    const again = createStore(() => ({ getItem: (k: string) => data.get(k) ?? null }) as unknown as Storage);
    expect(again.get().status).toBe("ready");
    expect(again.get().doc?.cv.person.name).toBe("Ana");
  });

  it.each(["{", "null", '{"cv":{}}', "[]"])("reports unreadable data instead of breaking: %s", (raw) => {
    const { data, storage } = memory();
    data.set(DOC_KEY, raw);
    const state = createStore(() => storage).get();
    expect(state).toMatchObject({ status: "empty", doc: null, unreadable: true });
  });

  it("keeps the CV when only the talk is damaged", () => {
    const raw = JSON.stringify({ ...newDoc({ origin: "file", cv: cvWithJob() }), messages: [{ nope: 1 }] });
    expect(parseDoc(raw)).toMatchObject({ messages: [], cv: { experience: [{ role: "Desarrolladora web junior" }] } });
  });

  it("saves the CV without the talk when the storage is almost full", () => {
    const { data, storage } = memory({ max: 2500 });
    const store = createStore(() => storage);
    store.open(newDoc({ origin: "file", cv: cvWithJob(), messages: [{ id: "1", role: "user", parts: [{ type: "text", text: "x".repeat(4000) }] }] }));
    expect(store.get().saving).toBe("ok");
    expect(parseDoc(data.get(DOC_KEY)!)?.messages).toEqual([]);
  });

  it("keeps working in memory when the storage is blocked", () => {
    const store = createStore(() => memory({ blocked: true }).storage);
    openScratch(store, "en");
    store.edit("person.name", "Ana");
    expect(store.get()).toMatchObject({ saving: "failed", doc: { cv: { lang: "en", person: { name: "Ana" } } } });
  });

  it("erases everything", () => {
    const { store, data } = opened();
    store.erase();
    expect(data.size).toBe(0);
    expect(store.get()).toMatchObject({ status: "empty", doc: null, past: [] });
  });

  it("ignores messages that belong to a CV no longer open", () => {
    const { store, doc } = opened();
    store.setMessages("another", [{ id: "1", role: "user", parts: [{ type: "text", text: "hola" }] }]);
    expect(doc().messages).toEqual([]);
  });
});

describe("what counts as said by the person", () => {
  it("takes a short field whole", () => {
    const { store, doc } = opened();
    store.edit("experience.j1.company", "Tienda Dos");
    expect(doc().sources.said).toEqual(["Tienda Dos"]);
  });

  it("does not vouch for a figure when the person only fixes a word next to it", () => {
    const { store, doc } = opened();
    store.edit("experience.j1.bullets.0", "Aumenté ventas 40% en caja.");
    expect(doc().sources.said).toEqual(["Aumenté"]);
    expect(findUnsupported(doc().cv, doc().sources).map((f) => f.value)).toContain("40%");
  });

  it("never learns from an accepted proposal", () => {
    const { store, doc } = opened();
    store.accept((cv) => applyOperations(cv, [{ op: "setSummary", value: "Vendí 900 cajas" }]));
    expect(doc().cv.summary).toBe("Vendí 900 cajas");
    expect(doc().sources.said).toEqual([]);
  });
});

describe("history", () => {
  it("goes back and forth, and a new change drops the redo", () => {
    const { store, doc } = opened();
    store.edit("person.name", "Ana");
    store.edit("person.name", "Eva");
    store.undo();
    expect(doc().cv.person.name).toBe("Ana");
    store.redo();
    expect(doc().cv.person.name).toBe("Eva");
    store.undo();
    store.edit("person.name", "Luz");
    expect(store.get().future).toEqual([]);
    store.undo();
    store.undo();
    expect(doc().cv.person.name).toBe("");
    store.undo();
    expect(doc().cv.person.name).toBe("");
  });

  it("does not record blank rows", () => {
    const { store, doc } = opened();
    store.addLine("experience.j1.bullets", 1);
    expect(doc().cv.experience[0].bullets).toHaveLength(3);
    store.removeLine("experience.j1.bullets.2");
    expect(store.get().past).toEqual([]);
    expect(doc().cv.experience[0].bullets).toHaveLength(2);
  });

  it("highlights only what an accepted proposal changed", () => {
    const { store } = opened();
    store.accept((cv) => applyOperations(cv, [{ op: "updateExperience", id: "j1", patch: { end: "2023" } }]));
    expect(store.get().changed).toEqual(["experience.j1"]);
    store.edit("person.name", "Ana");
    expect(store.get().changed).toEqual([]);
  });

  it("leaves the CV alone when a proposal no longer fits", () => {
    const { store, doc } = opened();
    const before = doc().cv;
    expect(() => store.accept((cv) => applyOperations(cv, [{ op: "removeItem", section: "experience", id: "gone" }]))).toThrow();
    expect(doc().cv).toBe(before);
  });
});

describe("facts without backing", () => {
  it("stops asking after a confirmation, and removes the sentence otherwise", () => {
    const { store, doc } = opened();
    const flags = () => findUnsupported(doc().cv, doc().sources);
    const flag = flags().find((f) => f.value === "40%")!;
    store.discard(flag);
    expect(doc().cv.experience[0].bullets).toEqual(["Abrí la tienda."]);
    store.undo();
    store.confirm(flag);
    expect(flags().some((f) => f.value === "40%")).toBe(false);
  });

  it.each(["es", "en"] as const)("the sample asks about exactly one figure and its proposal applies (%s)", (lang) => {
    const doc = sampleDoc(lang);
    expect(findUnsupported(doc.cv, doc.sources).map((f) => f.value)).toEqual(["30%"]);
    const call = doc.messages[1].parts.findLast((part) => part.type === "tool-proposeChanges");
    if (call?.type !== "tool-proposeChanges" || call.state !== "input-available") throw new Error("no proposal");
    const after = applyOperations(doc.cv, call.input.operations);
    expect(after.experience).toHaveLength(3);
    expect(findUnsupported(after, doc.sources).map((f) => f.value)).toEqual(["30%"]);
  });

  it("tells the talk when an accepted proposal is undone and redone", () => {
    const store = createStore(() => null);
    store.open(newDoc({ origin: "file", cv: cvWithJob() }));
    store.accept((cv) => applyOperations(cv, [{ op: "setSummary", value: "Cobro en caja" }]), "call-1");
    store.edit("person.location", "Puebla");
    store.undo();
    expect(store.get().doc?.undone).toEqual([]);
    store.undo();
    expect(store.get().doc?.undone).toEqual(["call-1"]);
    store.redo();
    expect(store.get().doc?.undone).toEqual([]);
  });
});

describe("dragging and marks", () => {
  const two = (): Cv => {
    const cv = cvWithJob();
    return { ...cv, experience: [...cv.experience, { ...cv.experience[0], id: "j2", bullets: ["Uno.", "Dos."] }] };
  };
  const lines = (cv: Cv) => cv.experience.map((job) => job.bullets);

  it("drops a line in its own job and in another, each as one step to undo", () => {
    const { store, doc } = opened(two());
    expect(store.dropLine("experience.j2.bullets", 0, "experience.j2.bullets", 1)).toBe(false);
    expect(store.dropLine("experience.j2.bullets", 0, "experience.j2.bullets", 2)).toBe(true);
    expect(lines(doc().cv)[1]).toEqual(["Dos.", "Uno."]);
    expect(store.dropLine("experience.j1.bullets", 1, "experience.j2.bullets", 1)).toBe(true);
    expect(lines(doc().cv)).toEqual([["Subí ventas 40% en caja."], ["Dos.", "Abrí la tienda.", "Uno."]]);
    store.undo();
    store.undo();
    expect(lines(doc().cv)).toEqual(lines(two()));
  });
  it("drops an item in its section and in another", () => {
    const { store, doc } = opened(two());
    expect(store.dropItem("j2", "experience", 0)).toBe(true);
    expect(doc().cv.experience.map((job) => job.id)).toEqual(["j2", "j1"]);
    const { section } = store.addSection("Proyectos")!;
    expect(store.dropItem("j1", section as `custom.${string}`, 0)).toBe(true);
    expect(doc().cv.custom[0].entries[0].id).toBe("j1");
    expect(store.dropItem("nobody", "experience", 0)).toBe(false);
  });
  it("marks nothing after a translation, nor after taking it back", () => {
    const { store, doc } = opened();
    store.applyTranslation({ ...doc().cv, lang: "en", summary: "Hello" });
    expect([store.get().changed, store.get().before]).toEqual([[], null]);
    store.undo();
    expect([store.get().changed, store.get().before]).toEqual([[], null]);
  });
});
