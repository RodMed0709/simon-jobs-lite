import { describe, expect, it } from "vitest";
import { emptyCv } from "../cv/schema";
import { outline, sectionOnScreen, type OutlineRef } from "./outline";

describe("outline", () => {
  it("follows the order of the page, with own sections and without hidden ones", () => {
    const cv = emptyCv("en");
    cv.sectionOrder = ["skills", "custom.a1", "experience"];
    expect(outline(cv)).toEqual(["person", "skills", "custom.a1", "experience"]);
  });
});

describe("sectionOnScreen", () => {
  const starts: [OutlineRef, number][] = [["person", 0], ["summary", 200], ["experience", 400], ["skills", 1300], ["languages", 1400]];
  const at = (scrolled: number, scrollable = 900) =>
    sectionOnScreen(starts.map(([ref, top]) => ({ ref, top: 50 + top - scrolled })), { top: 50, height: 600, scrolled, scrollable });

  it("starts at the head of the page", () => expect(at(0)).toBe("person"));
  it("marks a long section while it is read", () => expect(at(450)).toBe("experience"));
  it("reaches the last short section at the end", () => expect(at(900)).toBe("languages"));
  it("stays at the head when nothing scrolls", () => expect(at(0, 0)).toBe("person"));
  it("has nothing to mark on an empty page", () => {
    expect(sectionOnScreen([], { top: 0, height: 600, scrolled: 0, scrollable: 0 })).toBeNull();
  });
});
