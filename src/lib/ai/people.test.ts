import { expect, test } from "vitest";
import { addedTrade, renamedPeople } from "./people";

const cv = "Tech Lead. In charge of 6 people. Review code and help new engineers get started.";

test.each([
  ["Tech lead managing a team of 6 engineers", cv],
  ["Leads six senior engineers", cv],
  ["A cargo de 6 desarrolladores", "A cargo de 6 personas"],
  ["Leitet 6 Entwickler", "Verantwortlich für 6 Personen"],
])("people without a trade do not get one: %s", (text, known) => expect(renamedPeople(text, known)).toBeTruthy());

test.each([
  ["In charge of a team of 6", cv],
  ["In charge of 6 people", cv],
  ["Helps new engineers", cv],
  ["Lead of 6 engineers", "In charge of 6 engineers"],
  ["A cargo de 6 ingenieros", "In charge of six engineers, 6 people in all"],
  ["Built tools for 40 engineers", cv],
])("what was said stays: %s", (text, known) => expect(renamedPeople(text, known)).toBeNull());

test("a line on its own gets no trade either", () => {
  expect(addedTrade("Helped new engineers set up their laptops", "showed the new folks how to set up their laptops")).toBe("engineers");
  expect(addedTrade("Ayudé a los ingenieros nuevos", "helped the new engineers")).toBeNull();
  expect(addedTrade("Helped new team members", "showed the new folks")).toBeNull();
});
