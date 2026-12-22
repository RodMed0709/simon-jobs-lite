export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_TEXT_CHARS = 30_000;

export type ImportErrorCode = "unsupported" | "too_large" | "no_text" | "encrypted" | "corrupt" | "too_long";

export class ImportError extends Error {
  readonly code: ImportErrorCode;

  constructor(code: ImportErrorCode, options?: ErrorOptions) {
    super(`Import failed: ${code}`, options);
    this.name = "ImportError";
    this.code = code;
  }
}
