import { beforeEach, describe, expect, it } from "vitest";
import { emptyCv } from "../cv/schema";
import { newDoc, parseDoc } from "./doc";
import { createStore, type Store } from "./store";

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

describe("the look of a CV and the steps to undo", () => {
  let storage: Storage;
  let store: Store;
  const spanish = { ...emptyCv("es"), summary: "Hola" };
  const english = { ...emptyCv("en"), summary: "Hello" };
  const now = () => {
    const { cv, style, accent } = store.get().doc!;
    return [cv.lang, style, accent];
  };

  beforeEach(() => {
    storage = memory();
    store = createStore(() => storage);
    store.open(newDoc({ origin: "scratch", cv: spanish, style: "executive" }));
    store.applyTranslation(english);
  });

  it("undoes a change of style without touching the translation before it", () => {
    store.setStyle("harvard");
    store.undo();
    expect(now()).toEqual(["en", "executive", "#2b5a3a"]);
    store.redo();
    expect(now()).toEqual(["en", "harvard", "#2b5a3a"]);
    store.undo();
    store.undo();
    expect(now()[0]).toBe("es");
  });

  it("undoes a change of colour the same way", () => {
    store.setAccent("#7a2e3a");
    store.undo();
    expect(now()).toEqual(["en", "executive", "#2b5a3a"]);
  });

  it("adds no step when the style or colour was already that one", () => {
    const steps = store.get().past.length;
    store.setStyle("executive");
    store.setAccent("#2b5a3a");
    expect(store.get().past).toHaveLength(steps);
  });

  it("keeps the language of the CV after changing style and reloading", () => {
    store.setStyle("harvard");
    store = createStore(() => storage);
    expect(now().slice(0, 2)).toEqual(["en", "harvard"]);
  });

  it("does not tell the talk that a proposal was undone when only the style was", () => {
    store.accept((cv) => ({ ...cv, summary: "Hello there" }), "call-1");
    store.setStyle("ats");
    store.undo();
    expect(store.get().doc!.undone).toEqual([]);
    store.undo();
    expect(store.get().doc!.undone).toEqual(["call-1"]);
  });
});

describe("documents saved with the styles of before", () => {
  const saved = (style: unknown) => parseDoc(JSON.stringify({ ...newDoc({ origin: "file", cv: emptyCv("en") }), style }))?.style;

  it.each([
    ["classic", "harvard"],
    ["modern", "ats"],
    ["minimal", "ats"],
    ["editorial", "executive"],
    ["color", "executive"],
    ["tech", "tech"],
    ["something else", "harvard"],
    [undefined, "harvard"],
    ["toString", "harvard"],
  ])("%s opens as %s", (before, after) => expect(saved(before)).toBe(after));

  it("starts new ones with Harvard", () => expect(newDoc({ origin: "scratch", cv: emptyCv("en") }).style).toBe("harvard"));
});
