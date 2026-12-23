import { afterEach, describe, expect, it, vi } from "vitest";
import { chatBody } from "../state/chat";
import { emptyCv } from "../cv/schema";
import { importCv, translateCv } from "../state/api";
import { newDoc } from "../state/doc";
import { createStore } from "../state/store";
import { clampCrop, MAX_ZOOM, pan, placement, sideOf, WHOLE, zoomTo } from "./crop";
import { kindOf, type Photo } from "./file";
import { createPhotoStore, type Shelf } from "./store";

const SECRET = "data:image/jpeg;base64,PHOTOPHOTOPHOTO";
const photo: Photo = { source: SECRET, size: { width: 800, height: 600 }, crop: WHOLE, shape: "circle", picture: SECRET };
const doc = () => newDoc({ origin: "scratch", cv: { ...emptyCv("en"), summary: "Hello" }, style: "photo" });

function setUp(options: { full?: boolean } = {}) {
  const box: { saved?: Awaited<ReturnType<Shelf["read"]>> } = {};
  const shelf: Shelf = {
    read: async () => box.saved,
    write: async (saved) => {
      if (options.full) throw new Error("QuotaExceededError");
      box.saved = saved;
    },
    clear: async () => void delete box.saved,
  };
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  const docs = createStore(() => storage as unknown as Storage);
  const photos = createPhotoStore(docs, shelf);
  docs.open(doc());
  photos.start();
  return { box, data, docs, photos, again: () => createPhotoStore(docs, shelf) };
}

describe("where the photo is kept", () => {
  it("comes back with its own CV and never enters it", async () => {
    const { data, photos, again } = setUp();
    await photos.set(photo);
    expect([...data.values()].join()).not.toContain(SECRET);
    const next = again();
    next.start();
    await next.settled();
    expect(next.get().photo).toEqual(photo);
  });

  it.each(["erase", "open another", "sync with a tab that erased"])("goes away: %s", async (how) => {
    const { box, docs, photos } = setUp();
    await photos.set(photo);
    if (how === "erase") docs.erase();
    else if (how === "open another") docs.open(doc());
    else docs.sync(null);
    expect(photos.get().photo).toBeNull();
    await photos.settled();
    expect(box.saved).toBeUndefined();
  });

  it("leaves nothing when the CV is erased before the photo is saved", async () => {
    const { box, docs, photos } = setUp();
    const saving = photos.set(photo);
    docs.erase();
    await saving;
    await photos.settled();
    expect([box.saved, photos.get().photo]).toEqual([undefined, null]);
  });

  it("stays through undo and changes of style", async () => {
    const { docs, photos } = setUp();
    await photos.set(photo);
    docs.edit("summary", "Bye");
    docs.setStyle("harvard");
    docs.undo();
    docs.undo();
    expect(docs.get().doc).toMatchObject({ style: "photo", cv: { summary: "Hello" } });
    expect(photos.get().photo).toEqual(photo);
  });

  it("keeps the photo on the page and the CV safe when the browser is full", async () => {
    const { docs, photos } = setUp({ full: true });
    await photos.set(photo);
    expect(photos.get()).toEqual({ photo, saving: "failed" });
    docs.edit("summary", "Bye");
    expect(docs.get()).toMatchObject({ saving: "ok", doc: { cv: { summary: "Bye" } } });
  });
});

describe("the photo never travels", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is not in what /api/chat, /api/translate and /api/import get", async () => {
    const { docs, photos } = setUp();
    await photos.set(photo);
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      sent.push(`${url} ${String(init.body)}`);
      return Response.json({ cv: emptyCv("es") });
    });
    const open = docs.get().doc!;
    await translateCv({ cv: open.cv, to: "es" });
    await importCv({ text: "My resume", lang: "en" });
    sent.push(`/api/chat ${JSON.stringify(chatBody(open.messages, open, "en"))}`);
    expect(sent.map((body) => body.split(" ")[0])).toEqual(["/api/translate", "/api/import", "/api/chat"]);
    for (const body of sent) expect(body).not.toMatch(/PHOTO|data:image|"photo"|"picture"/);
  });
});

describe("cutting", () => {
  const size = { width: 1000, height: 500 };

  it("never leaves the picture", () => {
    expect(clampCrop({ x: -3, y: 9, zoom: 99 }, size)).toEqual({ x: 0.0625, y: 0.875, zoom: MAX_ZOOM });
    expect(pan(WHOLE, size, 0, 5)).toEqual(WHOLE);
    expect(pan(WHOLE, size, 5, 0).x).toBe(0.25);
  });

  it("follows the pointer one to one", () => {
    const before = placement(WHOLE, size);
    expect(placement(pan(WHOLE, size, 0.1, 0), size).left - before.left).toBeCloseTo(0.1);
  });

  it("zooms on the point under the pointer", () => {
    const crop = zoomTo(WHOLE, size, 2, 0.25, -0.25);
    const under = (c: typeof crop) => c.x * size.width + 0.25 * sideOf(size, c.zoom);
    expect(under(crop)).toBeCloseTo(under(WHOLE));
  });

  it("fills the frame at any zoom", () => {
    for (const zoom of [1, 1.7, 4]) {
      const { left, top, width, height } = placement(clampCrop({ x: 1, y: 0, zoom }, size), size);
      expect(Math.max(left, top)).toBeLessThan(1e-9);
      expect(Math.min(left + width, top + height)).toBeGreaterThan(1 - 1e-9);
    }
  });
});

describe("kinds of file", () => {
  const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
  it.each([
    ["\xff\xd8\xff\xe1....", "jpeg"],
    ["\x89PNG\r\n\x1a\n", "png"],
    ["RIFF\0\0\0\0WEBPVP8 ", "webp"],
    ["\0\0\0\x18ftypheic", "heic"],
    ["\0\0\0\x18ftypmif1", "heic"],
    ["GIF89a", null],
    ["<svg xmlns=", null],
    ["", null],
  ])("%j is %s", (start, kind) => expect(kindOf(bytes(start))).toBe(kind));
});
