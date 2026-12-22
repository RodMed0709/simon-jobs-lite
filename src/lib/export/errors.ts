export type ExportErrorCode = "unsupported_characters";

/** The PDF fonts cover Latin, Greek and Cyrillic. Word has fonts for the rest, so the DOCX still works. */
export class ExportError extends Error {
  readonly code: ExportErrorCode;
  readonly characters: string;

  constructor(code: ExportErrorCode, characters: string) {
    super(`Export failed: ${code} (${characters})`);
    this.name = "ExportError";
    this.code = code;
    this.characters = characters;
  }
}
