import { simulateReadableStream, type TextStreamPart, type ToolSet } from "ai";
import { describe, expect, it } from "vitest";
import { editsFor, editText } from "./after-decision";
import { cleanCalls, cleanDeep, withoutDashes } from "./dashes";
import { sampleCv } from "./fixtures";

const run = async (parts: object[], transform: () => TransformStream) => {
  const out: Record<string, unknown>[] = [];
  const stream = simulateReadableStream({ chunks: parts as TextStreamPart<ToolSet>[], initialDelayInMs: null, chunkDelayInMs: null });
  await stream.pipeThrough(transform()).pipeTo(new WritableStream({ write: (part) => void out.push(part) }));
  return out;
};

describe("the long dashes of the pencil", () => {
  it.each([
    ["Ich ändere nichts – erfundene Zahlen helfen dir nicht.", "Ich ändere nichts, erfundene Zahlen helfen dir nicht."],
    ["Você disse 20% — qual foi o período?", "Você disse 20%, qual foi o período?"],
    ["Fatto—dimmi di più.", "Fatto, dimmi di più."],
    ["— Excel\n— Shopify", "- Excel\n- Shopify"],
    ["Un poste–clé.", "Un poste-clé."],
    ["Listo —", "Listo"],
  ])("%s", (text, clean) => expect(withoutDashes(text, "")).toBe(clean));

  it.each(["2019 – 2021", "2019–2021", "10–15 personas", "März 2021 – heute", "mars 2021 – aujourd’hui", "Jan – Mar 2020", "2021 — Present", "fév. – juin 2020"])("keeps the range %s", (text) =>
    expect(withoutDashes(text, "")).toBe(text));

  it("keeps what the person wrote", () => {
    expect(withoutDashes("Dices «Ventas — zona norte» — ¿cuántas?", "Ventas — zona norte")).toBe("Dices «Ventas — zona norte», ¿cuántas?");
  });

  it("cleans a proposal and leaves quotes and ids", () => {
    const input = { reason: "Más claro — y corto", operations: [{ id: "a–b", patch: { role: "Chef – Koch", bullets: ["Vendo — y cobro"] } }], quote: "uno — dos" };
    expect(cleanDeep(input, "")).toEqual({ reason: "Más claro, y corto", operations: [{ id: "a–b", patch: { role: "Chef - Koch", bullets: ["Vendo, y cobro"] } }], quote: "uno — dos" });
  });

  it("works on the stream, even with the dash between two pieces", async () => {
    const text = await run(
      [{ type: "text-start", id: "1" }, { type: "text-delta", id: "1", text: "Sag mir mehr –" }, { type: "text-delta", id: "1", text: " wie viele? Von 2019" }, { type: "text-delta", id: "1", text: " – 2021." }, { type: "text-end", id: "1" }],
      editText(editsFor(sampleCv(), "de", false)),
    );
    expect(text.map((part) => part.text ?? "").join("")).toBe("Sag mir mehr, wie viele? Von 2019 – 2021.");
    const [call, result] = await run([{ type: "tool-call", input: { reason: "a — b" } }, { type: "tool-result", output: { why: "a — b" } }], cleanCalls(""));
    expect([call.input, result.output]).toEqual([{ reason: "a, b" }, { why: "a, b" }]);
  });
});
