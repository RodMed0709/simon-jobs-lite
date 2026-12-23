/** Lower case without accents, to compare what people write. The verifier has its own, stricter version. */
export const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Every string inside a value, however deep. */
export function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
}

/** The sentences of a text. "M.Sc.", "Dr." and "et al." do not end one. */
export const sentences = (text: string) =>
  text.split(/(?<=(?:\p{Ll}{3}|\p{N}|\p{Lu}{3}|[)"”%])[.!?])\s+(?=[\p{Lu}\p{N}¿¡"“])/u).map((sentence) => sentence.trim()).filter(Boolean);
