/** Bullets that Word draws with symbol fonts come out as private-use characters. */
const SYMBOL_BULLETS = /[\uf0a7\uf0b7\uf0d8\uf0fc\uf076\uf0a8]/g;

export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n?|[\u2028\u2029\v\f]/g, "\n")
    .replace(SYMBOL_BULLETS, "•")
    .replace(/[\ufb00-\ufb06]/g, (ligature) => ligature.normalize("NFKC"))
    // Control characters, soft hyphens, zero-width characters, leftover private-use glyphs.
    .replace(/[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u200b\u2060\ufeff\ue000-\uf8ff]/g, "")
    .replace(/[\t\u00a0\u2000-\u200a\u202f\u3000]/g, " ")
    .normalize("NFC")
    .split("\n")
    .map((line) => line.replace(/ {3,}/g, "  ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
