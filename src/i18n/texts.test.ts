import { expect, test } from "vitest";
import { en } from "./en";

/** Every text, with the ones that take a value filled in. */
function texts(node: unknown): string[] {
  if (typeof node === "string") return [node];
  if (typeof node === "function") return texts(node("1", 2, 3));
  return node && typeof node === "object" ? Object.values(node).flatMap(texts) : [];
}

test("English says resume and calls the axolotl it", () => {
  expect(texts(en).filter((text) => /\bCVs?\b|\b(?:he|him|his|himself)\b/i.test(text))).toEqual([]);
});
