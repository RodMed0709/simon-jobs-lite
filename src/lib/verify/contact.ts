import { fold, mask } from "./text";

const email = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/g;
const domain = "(?:[a-z0-9-]+\\.)+(?:com|org|net|edu|gob|gov|io|dev|app|me|co|mx|es|us|uk|ca|ar|cl|pe|info|biz|tech|ai|online|site|xyz|page|link|design|art|studio)";
const url = new RegExp(`(?:https?:\\/\\/|www\\.)[^\\s,;|<>()]+|(?<![a-z0-9@.-])${domain}(?![a-z0-9-])(?:\\/[^\\s,;|<>()]*)?|(?<![a-z0-9@.-])(?:[a-z0-9-]+\\.)+(?:de|fr|it|pt|ch|at|be|lu|br|eu)\\/[^\\s,;|<>()]*`, "g");
const notUrl = /^(?:asp|vb|ado|ml)\.net$/;
const digitRun = /\+?\(?\d[\d ().-]*\d/g;

type Span = { start: number; end: number };

function spans(text: string, pattern: RegExp): (Span & { text: string })[] {
  return [...text.matchAll(pattern)].map((m) => ({ start: m.index, end: m.index + m[0].length, text: m[0] }));
}

export type ContactFacts = {
  emails: (Span & { text: string })[];
  urls: (Span & { text: string })[];
  rest: string;
};

export function extractContact(folded: string): ContactFacts {
  let rest = folded;
  const emails = spans(rest, email);
  for (const { start, end } of emails) rest = mask(rest, start, end);
  const urls = spans(rest, url)
    .map((u) => ({ ...u, text: u.text.replace(/[.:!?'"]+$/, "") }))
    .filter((u) => !notUrl.test(u.text));
  for (const { start, end } of urls) rest = mask(rest, start, end);
  return { emails, urls, rest };
}

/** Digit runs written like a phone number, to keep them apart from figures. */
export function extractPhones(folded: string): (Span & { text: string })[] {
  return spans(folded, digitRun).filter(({ text, start }) => {
    const groups = text.match(/\d+/g) ?? [];
    const count = groups.join("").length;
    if (count > 15 || /[$\u20ac\u00a3]\s?$/.test(folded.slice(0, start))) return false;
    if (groups.every((group) => /^(?:19|20)\d\d$/.test(group))) return false;
    if (/^\d{1,3}(?:[ .]\d{3})*[ .]000$/.test(text) || /^\d+\.\d+$/.test(text)) return false;
    if (/^[+(]/.test(text)) return count >= 7;
    return count >= 10 || /^\d{4}[ -]\d{4}$/.test(text) || /^\d{3}[ .-]\d{3}[ .-]\d{3}$/.test(text);
  });
}

/** What the sources offer to check contact details against. */
export type ContactIndex = { emails: Set<string>; text: string; phones: { digits: string; plus: boolean }[] };

export function indexContact(source: string): ContactIndex {
  // A PDF may break a link or an email across two lines.
  const text = `${fold(source)}\n${fold(source).replace(/([-/._@])\s*\n\s*/g, "$1")}`;
  const phones: ContactIndex["phones"] = [];
  for (const run of spans(text, digitRun)) {
    const groups = run.text.match(/\d+/g) ?? [];
    const plus = run.text.startsWith("+");
    const all = groups.join("");
    phones.push({ digits: all, plus });
    if (all.length <= 13) continue;
    // Two numbers side by side: any stretch long enough to be a full number.
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j <= groups.length; j++) {
        const digits = groups.slice(i, j).join("");
        if (digits.length > 13) break;
        if (digits.length >= 10) phones.push({ digits, plus: plus && i === 0 });
      }
    }
  }
  return {
    emails: new Set(spans(text, email).map((e) => e.text)),
    text: text.replace(/https?:\/\/|www\./g, ""),
    phones,
  };
}

export function hasEmail(index: ContactIndex, value: string): boolean {
  return index.emails.has(value);
}

export function hasPhone(index: ContactIndex, value: string): boolean {
  const main = fold(value).replace(/\s*(?:ext|x|extension)\.?\s*\d+\s*$/, "");
  const digits = main.replace(/\D/g, "");
  if (!digits) return true;
  const plus = main.trim().startsWith("+");
  return index.phones.some((given) => {
    if (given.digits === digits) return true;
    const [long, short] = given.digits.length > digits.length ? [given, { digits, plus }] : [{ digits, plus }, given];
    if (!long.digits.endsWith(short.digits)) return false;
    // Only a country code may be missing on one side.
    const extra = long.digits.length - short.digits.length;
    return extra <= 3 && (short.digits.length >= 9 || (short.digits.length === 8 && long.plus && extra === 3));
  });
}

export function hasLink(index: ContactIndex, value: string): boolean {
  const link = fold(value).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
  if (!link) return true;
  const inText = (needle: string) =>
    new RegExp(`(?<![a-z0-9@./_-])${needle.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&")}(?!/?[a-z0-9_-]|\\.[a-z0-9])`).test(index.text);
  if (inText(link)) return true;
  // "mi linkedin es nadia-orozco"
  const profile = /^(linkedin|github|gitlab|behance|instagram|x|twitter)\.com\/(?:in\/)?@?([a-z0-9._-]{3,})$/.exec(link);
  return profile !== null && new RegExp(`(?<![a-z])${profile[1]}(?!\\.com|[a-z])`).test(index.text) && inText(profile[2]);
}
