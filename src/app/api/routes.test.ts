import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sampleCv } from "../../lib/ai/fixtures";

const { getModel, checkLimit } = vi.hoisted(() => ({ getModel: vi.fn(), checkLimit: vi.fn() }));
vi.mock("../../lib/ai/model", () => ({ getModel }));
vi.mock("../../lib/limits", () => ({ checkLimit }));

import { POST as chat } from "./chat/route";
import { POST as importRoute } from "./import/route";
import { POST as translate } from "./translate/route";

const SECRET = "Laura";
const post = (body: unknown, origin = "http://localhost") =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost", origin },
    body: JSON.stringify(body),
  });
const chatBody = {
  messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: `Hola, soy ${SECRET}` }] }],
  cv: sampleCv(),
  lang: "es",
};
const logs: string[] = [];

beforeEach(() => {
  logs.length = 0;
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logs.push(args.map(String).join(" ")));
  }
  checkLimit.mockResolvedValue({ ok: true });
});
afterEach(() => {
  expect(logs.join("\n")).not.toContain(SECRET);
  vi.restoreAllMocks();
});

it("streams the answer", async () => {
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "1" },
          { type: "text-delta", id: "1", delta: "Hola" },
          { type: "text-end", id: "1" },
          {
            type: "finish",
            finishReason: { unified: "stop", raw: undefined },
            usage: {
              inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 1, text: 1, reasoning: 0 },
            },
          },
        ],
      }),
    }),
  });
  getModel.mockReturnValue(model);
  const response = await chat(post(chatBody));
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('"delta":"Hola"');
  expect(model.doStreamCalls[0].maxOutputTokens).toBe(2000);
});

it("hides and does not log the details of a model failure", async () => {
  const fail = async () => {
    throw Object.assign(new Error(`prompt: ${SECRET}`), { requestBodyValues: SECRET });
  };
  getModel.mockReturnValue(new MockLanguageModelV4({ doStream: fail, doGenerate: fail }));
  const body = await (await chat(post(chatBody))).text();
  expect(body).toContain("model_error");
  expect(body).not.toContain(SECRET);

  const response = await importRoute(post({ text: SECRET, lang: "es" }));
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "model_error" });
});

it("stops before the model on a bad origin, bad input or a reached limit", async () => {
  getModel.mockReturnValue(new MockLanguageModelV4());
  expect((await chat(post(chatBody, "https://evil.example"))).status).toBe(403);
  expect((await importRoute(post({ text: "a".repeat(30_001), lang: "es" }))).status).toBe(413);
  expect((await translate(post({ cv: {}, to: "en" }))).status).toBe(400);
  expect(checkLimit).not.toHaveBeenCalled();

  checkLimit.mockResolvedValue({ ok: false, error: "limit_ip", status: 429 });
  const response = await translate(post({ cv: sampleCv(), to: "en" }));
  expect(response.status).toBe(429);
  expect(await response.json()).toEqual({ error: "limit_ip" });
});
