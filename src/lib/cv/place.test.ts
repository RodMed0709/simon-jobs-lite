import { describe, expect, it } from "vitest";
import { placeByDate } from "./place";

const job = (start: string, end: string) => ({ start, end });

describe("placeByDate", () => {
  const list = [job("mayo 2023", "Actual"), job("2020", "2022")];
  it.each([
    ["an older job goes last", job("2018", "2019"), 2],
    ["one in between", job("ene 2022", "abr 2023"), 1],
    ["a newer current job goes first", job("Mar 2026", "Present"), 0],
    ["a side job that ended goes under the current one", job("2024", "2025"), 1],
    ["without dates nobody can tell", job("", ""), null],
  ])("%s", (_, item, place) => expect(placeByDate(list, item)).toBe(place));
  it("does not guess when the others have no dates", () => expect(placeByDate([job("", "")], job("2020", "2021"))).toBeNull());
});
