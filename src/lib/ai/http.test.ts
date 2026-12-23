import { describe, expect, it } from "vitest";
import { isAllowedOrigin, readJson } from "./http";

describe("http", () => {
  const post = (headers: Record<string, string>, body = "{}") => new Request("http://x/api", { method: "POST", headers, body });

  it("checks the origin", () => {
    expect(isAllowedOrigin(post({}))).toBe(false);
    expect(isAllowedOrigin(post({ origin: "https://evil.com", "sec-fetch-site": "cross-site", host: "a.com" }))).toBe(false);
    expect(isAllowedOrigin(post({ origin: "https://a.com", host: "a.com" }))).toBe(true);
    expect(isAllowedOrigin(post({ origin: "https://a.com", "sec-fetch-site": "same-origin", host: "internal" }))).toBe(true);
  });

  it("limits the body by its real size", async () => {
    const json = { "content-type": "application/json" };
    await expect(readJson(post(json, `"${"a".repeat(205_000)}"`))).rejects.toThrow("too_large");
    await expect(readJson(post(json, "{"))).rejects.toThrow("bad_request");
    await expect(readJson(post({ "content-type": "text/plain" }))).rejects.toThrow("bad_request");
    expect(await readJson(post(json, '{"a":1}'))).toEqual({ a: 1 });
  });
});
