import { describe, expect, it } from "vitest";
import { emptyCv, type Cv } from "../cv/schema";
import { checkMatch } from "./check";

const entry = (id: string, title: string, bullets: string[] = []) => ({ id, title, subtitle: "", location: "", start: "", end: "", bullets });
const award = "1st place, ISBI 2025 cell challenge";
const paper = "Sample N. Counting cells with few labels. ISBI 2023.";
const only: Cv = { ...emptyCv("en"), custom: [{ id: "a", title: "Awards", entries: [entry("a1", award)] }] };
const both: Cv = { ...only, custom: [...only.custom, { id: "p", title: "Publicaciones", entries: [entry("p1", "", [paper])] }] };
const judge = (cv: Cv, what: string, status: "have" | "ask" | "missing", quote = "") => checkMatch({ requirements: [{ what, status, quote }] }, cv, "").requirements[0];

describe("publications", () => {
  it.each(["ask", "missing", "have"] as const)("finds the paper when the model says %s", (status) =>
    expect(judge(both, "Publications in MICCAI or ISBI", status, status === "have" ? award : "")).toMatchObject({ status: "have", quote: paper }));
  it("never takes an award for a paper", () => expect(judge(only, "Publications in MICCAI or ISBI", "have", award)).toMatchObject({ status: "ask", quote: "" }));
  it.each(["Publications in NeurIPS", "5 publications in ISBI", "First-author papers in ISBI"])("asks about %s", (what) => expect(judge(both, what, "have", paper).status).toBe("ask"));
  it("keeps a quoted paper when no venue is named", () => expect(judge(both, "Peer-reviewed publications", "have", paper)).toMatchObject({ status: "have", quote: paper }));
  it("reads two papers quoted together", () => expect(judge(both, "Peer-reviewed publications in medical imaging", "have", `Another one. MICCAI 2024.\n${paper}`)).toMatchObject({ status: "have", quote: paper }));
  it("leaves posts on social media alone", () => expect(judge(only, "Publicaciones en redes sociales", "have", award).status).toBe("have"));
});
