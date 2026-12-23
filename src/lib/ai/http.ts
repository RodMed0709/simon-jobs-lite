/** What the three AI routes share: origin check, body size, error answers and logs without personal text. */

import type { LanguageModelUsage } from "ai";
import type { ApiError } from "../cv/contracts";

export const MAX_BODY_BYTES = 200 * 1024;
/** Amplify ends a request at 60 seconds; stopping earlier lets us answer with an error of our own. */
export const MODEL_TIMEOUT_MS = 55_000;

const STATUS: Record<ApiError, number> = {
  bad_request: 400,
  needs_account: 401,
  too_large: 413,
  limit_ip: 429,
  limit_global: 429,
  model_error: 502,
};

export class RequestError extends Error {
  constructor(readonly code: ApiError) {
    super(code);
    this.name = "RequestError";
  }
}

export function errorResponse(error: ApiError, status = STATUS[error]): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function hostOf(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

/**
 * Keeps other websites from using these routes through their visitors' browsers.
 * It does not stop a script that writes its own headers: the usage limits do that.
 */
export function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  // Browsers set this header themselves, and it survives a CDN that rewrites Host.
  if (request.headers.get("sec-fetch-site") === "same-origin") return true;

  const allowed = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((entry) => entry.trim().replace(/\/$/, ""));
  if (allowed.includes(origin)) return true;

  const host = hostOf(origin);
  return host !== null && host === request.headers.get("host");
}

/** Reads the body up to the limit, whatever Content-Length says. */
export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new RequestError("bad_request");
  }
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) throw new RequestError("too_large");
  if (!request.body) throw new RequestError("bad_request");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      throw new RequestError("too_large");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new RequestError("bad_request");
  }
}

/**
 * SDK errors carry the whole prompt and answer, so only the kind of failure is logged.
 */
export function logModelError(route: string, error: unknown): void {
  const details = error as { name?: unknown; statusCode?: unknown } | null;
  console.error(
    JSON.stringify({
      event: "model_error",
      route,
      name: typeof details?.name === "string" ? details.name : "unknown",
      status: typeof details?.statusCode === "number" ? details.statusCode : undefined,
    }),
  );
}

export function logUsage(route: string, usage: LanguageModelUsage): void {
  console.info(
    JSON.stringify({
      event: "usage",
      route,
      input: usage.inputTokens,
      cached: usage.inputTokenDetails?.cacheReadTokens,
      stored: usage.inputTokenDetails?.cacheWriteTokens,
      output: usage.outputTokens,
    }),
  );
}

/** JSON that cannot close the tag it is placed in. */
export function dataJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}
