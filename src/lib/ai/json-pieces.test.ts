import { describe, expect, it } from "vitest";
import { joinPieces } from "./json-pieces";

describe("an answer in pieces", () => {
  it("joins the objects and ignores braces inside strings", () => {
    expect(joinPieces('{"a":{"b":"} { \\" {"}}{"c":[1]}\n{"c":[2],"a":{"b":"} { \\" {"}}')).toEqual({ a: { b: '} { " {' }, c: [1, 2] });
  });
  it("gives up when a piece is cut, broken or says something else", () => {
    expect(joinPieces('{"a":1}{"b":')).toBeNull();
    expect(joinPieces('{"a":1}{b}')).toBeNull();
    expect(joinPieces('{"a":1}{"a":2}')).toBeNull();
    expect(joinPieces("no JSON here")).toBeNull();
  });
});
