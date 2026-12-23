/** Calls to /api/import and /api/translate from the browser. The chat has its own transport in use-cv-chat.ts. */

import type { ImportRequest, ImportResponse, TranslateRequest, TranslateResponse } from "../cv/contracts";
import { accounts } from "./account";
import { throwIfBlocked } from "./chat";
import { cvSchema, type Cv } from "../cv/schema";

/** Errors carry the ApiError code in the message; `failureOf` reads it. */
async function post(url: string, body: ImportRequest | TranslateRequest, signal?: AbortSignal): Promise<{ cv: Cv; kept: number }> {
  const response = await accounts.withAccount(() =>
    fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal }),
  );
  await throwIfBlocked(response);
  if (!response.ok) throw new Error(await response.text());
  const { cv, kept = 0 } = (await response.json()) as ImportResponse & Partial<TranslateResponse>;
  const parsed = cvSchema.safeParse(cv);
  if (!parsed.success) throw new Error("model_error");
  return { cv: parsed.data, kept };
}

export const importCv = (body: ImportRequest, signal?: AbortSignal) => post("/api/import", body, signal).then(({ cv }) => cv);
export const translateCv = (body: TranslateRequest, signal?: AbortSignal) => post("/api/translate", body, signal);
