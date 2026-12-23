import { describe as suite, expect, it } from "vitest";
import { applyOperations } from "../cv/operations";
import type { Operation } from "../cv/proposal";
import { cvSchema, type Cv } from "../cv/schema";
import { findUnsupported } from "../verify";
import { newDoc, parseDoc } from "./doc";
import { omittedLines } from "./omitted";
import { changedBlocks } from "./paths";
import { describe, touchedBlocks } from "./preview";
import { parts } from "./progress";
import { review } from "./review";
import { sampleDoc } from "./sample";
import { createStore } from "./store";

const doc = sampleDoc("es");
const [job] = doc.cv.experience;
const entry = { id: "e1", title: "Mural del barrio", subtitle: "Colectivo Nube", location: "", start: "", end: "2019", bullets: ["Pinté 3 bardas", "Junté a los vecinos"] };
const cv: Cv = { ...doc.cv, custom: [{ id: "p", title: "Proyectos", entries: [entry] }], sectionOrder: [...doc.cv.sectionOrder, "custom.p"] };
const sources = { file: JSON.stringify(cv), said: [], confirmed: [] };
const ops = (...list: unknown[]) => list as Operation[];
const show = (...list: unknown[]) => describe(cv, ops(...list), (ref, now) => now.custom.find((s) => `custom.${s.id}` === ref)?.title ?? ref);

suite("saved resumes", () => {
  it("opens one from before sections and titles existed", () => {
    const old = JSON.parse(JSON.stringify(doc));
    delete old.cv.custom;
    delete old.cv.headings;
    expect(parseDoc(JSON.stringify(old))?.cv).toEqual(doc.cv);
    expect(parseDoc(JSON.stringify({ ...doc, cv }))?.cv).toEqual(cv);
  });
});

suite("the card", () => {
  it("tells where a new section goes and what it brings", () => {
    const [group] = show({ op: "addSection", title: "Premios", entries: [{ ...entry }], after: "experience" });
    expect(group).toMatchObject({ kind: "newSection", title: "Premios", previous: "experience", entries: [{ title: "Mural del barrio" }] });
  });

  it("follows the steps: a later one sees what an earlier one did", () => {
    const groups = show({ op: "addSection", title: "Premios", entries: [] }, { op: "addEntry", section: "Premios", item: { ...entry } }, { op: "renameSection", section: "Premios", title: "Logros" }, { op: "hideSection", section: "Logros" });
    expect(groups.map((group) => [group.kind, group.title])).toEqual([["newSection", "Premios"], ["add", "Premios"], ["update", "Premios"], ["hide", "Logros"]]);
  });

  it("shows before and after when something moves", () => {
    const text = (pieces: { text: string }[]) => pieces.map((piece) => piece.text).join(" ");
    const [moved] = show({ op: "moveItem", id: job.id, section: "Proyectos" });
    expect([moved.title, text(moved.changes[0].before), text(moved.changes[0].after)]).toEqual([`${job.role}, ${job.company}`, "experience", "Proyectos"]);
    const [order] = show({ op: "moveSection", section: "Proyectos", position: "first" });
    expect(text(order.changes[0].after)).toMatch(/^Proyectos, summary/);
    const [renamed] = show({ op: "renameSection", section: "experience", title: "Trayectoria" });
    expect([text(renamed.changes[0].before), text(renamed.changes[0].after)]).toEqual(["Experiencia profesional", "Trayectoria"]);
    const [line] = show({ op: "moveBullet", from: job.id, text: job.bullets[0], to: "Proyectos" });
    expect([line.title, text(line.changes[0].after)]).toEqual([job.bullets[0], "Proyectos"]);
  });

  it("marks the blocks it would touch", () => {
    expect(touchedBlocks(cv, ops({ op: "updateEntry", id: "e1", patch: {} }, { op: "renameSection", section: "Proyectos", title: "x" }, { op: "moveItem", id: job.id, section: "Proyectos" }))).toEqual([
      "custom.p.entries.e1", "custom.p", `experience.${job.id}`,
    ]);
  });
});

suite("what would be lost", () => {
  it("is nothing when moving or hiding", () => {
    for (const op of [{ op: "moveItem", id: job.id, section: "Proyectos" }, { op: "moveItem", id: doc.cv.skills[0].id, section: "Proyectos" }, { op: "hideSection", section: "experience" }, { op: "moveBullet", from: job.id, text: job.bullets[0], to: "Proyectos" }]) {
      expect(review(cv, sources, ops(op)), op.op).toEqual({ unsupported: [], lost: [], lines: [], skills: [], unmentioned: [] });
    }
  });

  it("names everything a removed section held", () => {
    const { lost, lines } = review(cv, sources, ops({ op: "removeSection", section: "Proyectos" }));
    expect(lines).toEqual(entry.bullets);
    expect(lost).toEqual(expect.arrayContaining(["Mural del barrio", "Colectivo Nube", "2019"]));
  });

  it("notices a fact nobody gave in a new entry", () => {
    const found = review(cv, sources, ops({ op: "addEntry", section: "Proyectos", item: { ...entry, subtitle: "Fundación Zafiro", bullets: ["Junté 480 firmas"] } }));
    expect(found.unsupported.map((flag) => flag.value).join()).toMatch(/Zafiro.*480|480.*Zafiro/);
  });
});

suite("the page", () => {
  it("marks what moved, changed title or is new, and nothing else", () => {
    const after = (...list: unknown[]) => changedBlocks(cv, applyOperations(cv, ops(...list)));
    expect(after({ op: "moveSection", section: "Proyectos", position: "first" })).toEqual(["custom.p"]);
    expect(after({ op: "renameSection", section: "skills", title: "Lo que sé" })).toEqual(["skills"]);
    expect(after({ op: "moveItem", id: job.id, section: "Proyectos" })).toEqual([`custom.p.entries.${job.id}`]);
    expect(after({ op: "hideSection", section: "skills" })).toEqual([]);
    expect(after({ op: "addSection", title: "Premios", entries: [{ title: "Uno" }] })).toEqual(["custom.sec-1.entries.entry-1", "custom.sec-1"]);
  });

  it("does by hand what the chat does, one undo each", () => {
    const store = createStore(() => null);
    store.open(newDoc({ origin: "scratch", cv }));
    const now = () => store.get().doc!.cv;
    const made = store.addSection("Premios")!;
    store.edit(`${made.section}.entries.${made.entry}.title`, "Mejor pan");
    expect(now().custom[1]).toMatchObject({ title: "Premios", entries: [{ title: "Mejor pan" }] });
    store.renameSection("experience", "Trayectoria");
    expect(now().headings).toEqual({ experience: "Trayectoria" });
    store.hideSection("experience");
    expect([now().sectionOrder.includes("experience"), store.get().hid]).toEqual([false, true]);
    store.undo();
    expect([now().sectionOrder.includes("experience"), store.get().hid && store.get().removed]).toEqual([true, null]);
    expect(store.moveItemTo(job.id, "custom.p")).toBe(true);
    expect(store.moveItem("custom.p.entries", job.id, -1)).toBe(true);
    expect(now().custom[0].entries[0].id).toBe(job.id);
    expect(store.moveItemTo(job.id, "languages")).toBe(false);
    store.removeSection("custom.p");
    expect(now().custom).toHaveLength(1);
    store.undo();
    expect(now().custom[0].entries).toHaveLength(2);
  });
});

suite("the other checks", () => {
  it("compares the facts of a section with their sources", () => {
    expect(findUnsupported(cv, sources)).toEqual([]);
    const flags = findUnsupported(cv, { file: "", said: [], confirmed: [] }).filter((flag) => flag.path.startsWith("custom."));
    expect(flags.map((flag) => flag.path.split("e1.")[1])).toEqual(["title", "subtitle", "end", "bullets.0"]);
  });

  it("does not ask for optional sections, nor for one that was hidden", () => {
    expect(parts(cv)).toEqual(parts(doc.cv));
    const hidden = cvSchema.parse({ ...cv, languages: [], sectionOrder: cv.sectionOrder.filter((ref) => ref !== "languages") });
    expect(parts(hidden).map((part) => part.key)).not.toContain("languages");
  });

  it("does not list as left out what is in a section", () => {
    expect(omittedLines("Mural del barrio, Colectivo Nube\nPinté 3 bardas\nEstado civil: soltera feliz", cv)).toEqual(["Estado civil: soltera feliz"]);
  });
});
