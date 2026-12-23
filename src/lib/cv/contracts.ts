import type { Cv, Lang } from "./schema";

/** A fact in the CV that neither the original file nor the person's own messages support. */
export type Flag = {
  /** Stable for the same place and value, so a confirmation survives re-renders. */
  id: string;
  /** e.g. "experience.<id>.bullets.0", "person.phone" */
  path: string;
  kind: "number" | "date" | "organization" | "title" | "contact";
  value: string;
};

/** Everything the person gave us. Assistant text never goes here. */
export type Sources = {
  /** Text extracted from the uploaded file; "" when starting from scratch. */
  file: string;
  /** What the person typed in the chat or edited by hand. */
  said: string[];
  /** Values the person confirmed by hand. */
  confirmed: string[];
};

// HTTP. Errors are JSON: { error: ApiError }.
/** "needs_account": registration is on and this is not the sample. */
export type ApiError = "needs_account" | "limit_ip" | "limit_global" | "too_large" | "bad_request" | "model_error";
/** POST /api/import */
export type ImportRequest = { text: string; lang: Lang };
export type ImportResponse = { cv: Cv };
/** POST /api/translate */
export type TranslateRequest = { cv: Cv; to: Lang };
/** `kept`: how many texts stayed in the original language because no translation was faithful. */
export type TranslateResponse = { cv: Cv; kept: number };
/** POST /api/chat takes { messages: UIMessage[], cv: Cv, lang: Lang } and answers a UI message stream. */
