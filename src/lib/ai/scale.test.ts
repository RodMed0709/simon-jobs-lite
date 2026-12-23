import { describe, expect, it } from "vitest";
import { checkMatch } from "../advice/check";
import { sampleCv } from "./fixtures";
import { proposalGap } from "./proposal-rules";
import { inventedRank, inventedSize, stutter } from "./scale";

const cv = sampleCv();
const gap = (operation: object, said = "") => proposalGap({ reason: "x", operations: [operation as never] }, cv, said);

describe("sizes without a figure", () => {
  it("stops a size that nobody gave", () => {
    expect(inventedSize("Sistemas que manejan millones de transacciones", "Procesa facturas")).toBe("millones");
    expect(gap({ op: "setSummary", value: "Supervisora en tiendas con millones de clientes" })).toContain("millones");
  });
  it("lets through what a figure or the other language backs", () => {
    expect(inventedSize("thousands of products", "1,200 productos")).toBeNull();
    expect(inventedSize("millions of invoices", "millones de facturas")).toBeNull();
    expect(inventedSize("millions of invoices", "2,000,000 facturas")).toBeNull();
    expect(inventedSize("5 miles from home", "")).toBeNull();
  });
});

describe("ranks", () => {
  it("stops a rank that the source does not have", () => {
    expect(inventedRank("Ingeniero de software senior", "Staff Software Engineer")).toBe("senior");
    expect(gap({ op: "setPerson", patch: { headline: "Directora de tienda" } })).toContain("directora");
  });
  it("lets through the same rank, or one the person gave", () => {
    expect(inventedRank("Ingeniera Sr.", "Senior Engineer")).toBeNull();
    expect(gap({ op: "setPerson", patch: { headline: "Directora de tienda" } }, "Ahora soy directora")).toBeNull();
  });
});

it("notices a sentence that repeats itself", () => {
  expect(stutter("Engineer with experience of Node.js and TypeScript experience building APIs")).toBe("experience");
  expect(stutter("Experience in sales. I enjoy teaching people and have experience abroad")).toBeNull();
});

describe("years an ad asks for", () => {
  const ask = (what: string) => checkMatch({ requirements: [{ what, status: "have", quote: "Supervisora" }] }, cv, "", new Date("2026-12-22")).requirements[0];
  it("shows the dates it counted", () => {
    expect(ask("3 años de experiencia")).toMatchObject({ status: "have", quote: "Mar 2021 - Actual" });
  });
  it("adds them up even when the model doubts, and not beyond the dates", () => {
    const doubt = (what: string) => checkMatch({ requirements: [{ what, status: "ask", quote: "" }] }, cv, "", new Date("2026-12-22")).requirements[0].status;
    expect(doubt("5+ años de experiencia")).toBe("have");
    expect(doubt("10+ years of experience")).toBe("ask");
    expect(doubt("5 años en enfermería")).toBe("ask");
  });
  it("asks when the years are of one tool", () => {
    expect(ask("3 años de experiencia en Excel").status).toBe("ask");
  });
});
