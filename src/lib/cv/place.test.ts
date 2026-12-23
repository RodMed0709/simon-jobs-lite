import { describe, expect, it } from "vitest";
import { isCurrent, placeByDate } from "./place";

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
  it.each(["2+ years", "más de 2 años", "to date", "a la fecha", "En curso", ""])("an end that reads '%s' is still going on", (end) => {
    const jobs = [job("Oct 2024", end), job("2021", "2024")];
    expect(placeByDate(jobs, job("December 2026", "Present"))).toBe(0);
    expect(placeByDate(jobs, job("2022", "Present"))).toBe(1);
  });
  it.each(["2 years", "Dec 2023"])("'%s' is not", (end) => expect(isCurrent(job("2021", end))).toBe(false));
  it("does not guess when the others have no dates", () => expect(placeByDate([job("", "")], job("2020", "2021"))).toBeNull());
});
