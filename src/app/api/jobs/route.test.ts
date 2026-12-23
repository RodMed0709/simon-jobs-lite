import { beforeEach, expect, it, vi } from "vitest";

const { findJobs, checkLimit } = vi.hoisted(() => ({ findJobs: vi.fn(), checkLimit: vi.fn() }));
vi.mock("../../../lib/jobs/search", () => ({ findJobs }));
vi.mock("../../../lib/limits", () => ({ checkLimit }));

import { POST } from "./route";

const post = (body: unknown, origin = "http://localhost") =>
  POST(new Request("http://localhost/api/jobs", { method: "POST", headers: { "content-type": "application/json", host: "localhost", origin }, body: JSON.stringify(body) }));
const body = { words: ["nurse"], country: null };

beforeEach(() => {
  findJobs.mockReset().mockResolvedValue({ jobs: [], down: ["jobicy"] });
  checkLimit.mockReset().mockResolvedValue({ ok: true });
});

it("passes on only the words and the country", async () => {
  const response = await post({ ...body, cv: { person: { name: "Laura" } } });
  expect(await response.json()).toEqual({ jobs: [], down: ["jobicy"] });
  expect(findJobs).toHaveBeenCalledWith(body);
});

it("refuses other sites, strange words and people over the limit before asking anyone", async () => {
  expect((await post(body, "https://evil.example")).status).toBe(403);
  expect((await post({ words: ["laura@example.com"], country: null })).status).toBe(400);
  expect((await post({ ...body, country: "https://evil.example" })).status).toBe(400);
  checkLimit.mockResolvedValue({ ok: false, error: "limit_ip", status: 429 });
  expect((await post(body)).status).toBe(429);
  expect(findJobs).not.toHaveBeenCalled();
});

it("says so when no source answered", async () => {
  findJobs.mockResolvedValue({ jobs: [], down: ["himalayas", "jobicy"] });
  expect((await post(body)).status).toBe(502);
});
