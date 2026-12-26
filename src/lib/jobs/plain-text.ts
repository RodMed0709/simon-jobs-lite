/** Job ads arrive as HTML written by strangers. Only their words go on: the page never renders their markup. */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", bull: "•" };

function decode(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi, (whole, decimal?: string, hex?: string, name?: string) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? whole;
    const code = decimal ? Number(decimal) : parseInt(hex ?? "", 16);
    return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : "";
  });
}

/** Control, zero-width and direction characters: they can hide text from whoever reads the ad. */
const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\u{e0000}-\u{e007f}]/gu;

export function htmlToText(html: string): string {
  // A tag ends at the next "<" too: thousands of tags left open would otherwise keep the server busy for minutes.
  const text = html
    .replace(/<!--[^]*?(?:-->|$)/g, "")
    .replace(/<(script|style|template|iframe)\b[^]*?(?:<\/\1\s*>|$)/gi, "")
    .replace(/<li\b[^<>]*>/gi, "\n• ")
    .replace(/<\/?(?:p|div|ul|ol|h[1-6]|br|tr|table|section)\b[^<>]*>/gi, "\n")
    .replace(/<\/?[a-z][^<>]*>/gi, "");
  // Decoded last: an escaped tag stays as text.
  return tidy(decode(text));
}

const tidy = (text: string) =>
  text
    .replace(/\r/g, "\n")
    .replace(INVISIBLE, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/•\n+/g, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** A title or a name: one line, without markup. */
export const oneLine = (value: string, max: number) => htmlToText(value).replace(/\s+/g, " ").slice(0, max).trim();

/** Where an ad stops talking about the company. */
const DUTIES = /^\W*(?:(?:key |your |main |job |essential |minimum |basic )?(?:responsibilities|requirements|qualifications|duties)|what you|what we.re looking|who you are|about the (?:role|job|position)|the role|your role|you will|responsabilidades|requisitos|funciones|qu[eé] har[aá]s|sobre el puesto|perfil)/im;

/** The part of a long ad that says what the job asks for, ended at a whole line. */
export function fitAd(text: string, max: number): { text: string; cut: boolean } {
  if (text.length <= max) return { text, cut: false };
  const start = text.search(DUTIES);
  // From the duties, or from as late as still fills the space.
  const from = start > 0 ? Math.min(start, text.lastIndexOf("\n", text.length - max) + 1) : 0;
  const piece = text.slice(from, from + max);
  const end = from + max < text.length ? piece.lastIndexOf("\n") : -1;
  return { text: (end > max / 2 ? piece.slice(0, end) : piece).trim(), cut: true };
}
