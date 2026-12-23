import { describe, expect, it } from "vitest";
import { emptyCv } from "../cv/schema";
import { sampleCv } from "./fixtures";
import { repairProposal } from "./proposal-repair";
import { proposalGap } from "./proposal-rules";

describe("proposal checks", () => {
  const gap = (operation: unknown, said = "") =>
    proposalGap({ reason: "", operations: [operation as never] }, sampleCv(), said);
  const job = { role: "Gerente", company: "Abarrotes Ficticios", location: "", start: "ene 2025", end: "Actual", bullets: ["Hago horarios"] };

  it("refuses gaps, invented figures and dates, and changes that do nothing", () => {
    expect(gap({ op: "addExperience", item: { ...job, bullets: [""] } }, "enero 2025")).toMatch("empty bullet");
    expect(gap({ op: "setSummary", value: "Subí ventas [X]%" })).toMatch("placeholder");
    expect(gap({ op: "setSummary", value: "Subí ventas 30%" })).toMatch("30%");
    expect(gap({ op: "updateExperience", id: "job1", patch: { end: "dic 2024" } }, "enero 2025")).toMatch("2024");
    expect(gap({ op: "setSectionOrder", order: sampleCv().sectionOrder })).toMatch("changes nothing");
    expect(gap({ op: "updateExperience", id: "nope", patch: { end: "2021" } })).toMatch("changes nothing");
  });

  it("accepts what the person said", () => {
    expect(gap({ op: "addExperience", item: job }, "desde enero 2025")).toBeNull();
    expect(gap({ op: "addExperience", item: job }, "desde enero del 25")).toBeNull();
    expect(gap({ op: "addExperience", item: job }, "hace dos meses")).toBeNull();
    expect(gap({ op: "setSummary", value: "Subí ventas 30%" }, "subieron 30 por ciento")).toBeNull();
  });

  it("repairs operations sent as a string", () => {
    expect(JSON.parse(repairProposal('{"reason":"a","operations":"[{\\"op\\":\\"x\\"}]"}', emptyCv("es"), "")!).operations).toEqual([{ op: "x" }]);
    expect(repairProposal('{"operations":[]}', emptyCv("es"), "")).toBeNull();
    expect(repairProposal("{", emptyCv("es"), "")).toBeNull();
  });
});

it("does not count years of experience on its own", () => {
  const gap = (value: string, said = "") => proposalGap({ reason: "x", operations: [{ op: "setSummary", value }] }, sampleCv(), said);
  expect(gap("Supervisora con más de 17 años de experiencia.")).toMatch("17 años");
  expect(gap("Supervisora con 17 años de experiencia.", "Llevo 17 años en tiendas")).toBeNull();
  expect(gap("Supervisora con 17 años de experiencia.", "Atiendo a 17 clientes")).toMatch("17 años");
  expect(gap("Supervisora con cinco años de experiencia.")).toMatch("cinco años");
  expect(gap("Supervisora con 5 años de experiencia.", "llevo cinco años ahí")).toBeNull();
});
