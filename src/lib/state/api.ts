import type { ImportRequest, ImportResponse, TranslateRequest, TranslateResponse } from "../cv/contracts";
import { cvSchema, type Cv } from "../cv/schema";

/** Errors carry the ApiError code in the message; `failureOf` reads it. */
async function post(url: string, body: ImportRequest | TranslateRequest, signal?: AbortSignal): Promise<Cv> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw new Error(await response.text());
  const { cv } = (await response.json()) as ImportResponse | TranslateResponse;
  const parsed = cvSchema.safeParse(cv);
  if (!parsed.success) throw new Error("model_error");
  return parsed.data;
}

export const importCv = (body: ImportRequest, signal?: AbortSignal) => post("/api/import", body, signal);
export const translateCv = (body: TranslateRequest, signal?: AbortSignal) => post("/api/translate", body, signal);
