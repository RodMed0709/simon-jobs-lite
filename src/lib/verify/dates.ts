import { langs } from "../lang";
import { months } from "../months";
import { fold, mask } from "./text";

export type DateFact = { start: number; end: number; year?: number; month?: number; day?: number };

/** Every name of each month, without repeats. English also writes "sept", and Spanish "setiembre". */
const monthNames = Array.from({ length: 12 }, (_, i) =>
  [...new Set([...langs.flatMap((lang) => [months[lang].long[i], months[lang].short[i]]).map((name) => fold(name).replace(".", "")), ...(i === 8 ? ["setiembre", "sept"] : [])])].sort((a, b) => b.length - a.length),
);
/** Months that are also words or names: "rolled out 15 stores", "Marco", "gen 2". They need a date around them, or a year that ends the line or opens a range: "Gerente Março 2021 - Atual". */
const DOUBTFUL = "out|gen|mag|marco";
const anyMonth = (names: string[]) => `(?<![a-z])(?:${names.join("|")})(?![a-z])\\.?`;
const sure = monthNames.flat().filter((name) => !DOUBTFUL.split("|").includes(name));
const MONTH = `(?:${anyMonth(sure)}|(?<=(?:^|[\\n(;]|\\d\\s*(?:de\\s+)?|(?<![a-z])(?:em|desde|ate|dal|di|nel|a|da)\\s|\\s-\\s*)\\s*)(?:${DOUBTFUL})(?![a-z])\\.?(?=[\\s/]*(?:de\\s+)?(?:19|20)?\\d\\d(?!\\d)|\\s*$)|(?<![a-z])(?:${DOUBTFUL})\\.?(?=\\s+(?:de\\s+)?(?:19|20)\\d\\d\\s*(?:-|\\n|$)))`;
const SURE_MONTH = anyMonth(sure);
const YEAR = "(?:19[4-9]\\d|20[0-4]\\d)(?![\\da-z%]|[.,]\\d)";
const ORDINAL = "(?:st|nd|rd|th|er|o|\u00ba|\u00b0|\\.)?";
const GAP = "[\\s,/'-]*(?:(?:de|del|of)\\s+)?";
const NUMERIC_START = "(?<![\\d$.,]|\\d[-/])";
const NUMERIC_END = "(?![\\d%]|[-/.,]\\d)";

const monthNumber = (name: string) => {
  const plain = name.replace(".", "");
  return monthNames.findIndex((names) => names.includes(plain)) + 1;
};
const fullYear = (yy: string) => (Number(yy) > 49 ? 1900 : 2000) + Number(yy);

type Rule = { pattern: string; read: (m: RegExpExecArray) => Omit<DateFact, "start" | "end">[] };

const validMonth = (n: number) => n >= 1 && n <= 12;

const rules: Rule[] = [
  {
    // "enero - agosto 2018": both months share the year
    pattern: `(${MONTH})\\s*(?:-|a|al|to|y|and|hasta|until|au|et|bis|und|ate|e)\\s*(${MONTH})${GAP}(${YEAR})`,
    read: (m) => [
      { year: Number(m[3]), month: monthNumber(m[1]) },
      { year: Number(m[3]), month: monthNumber(m[2]) },
    ],
  },
  {
    pattern: `(?<!\\d)(\\d{1,2})${ORDINAL}${GAP}(${MONTH})${GAP}(${YEAR})`,
    read: (m) => [{ year: Number(m[3]), month: monthNumber(m[2]), day: Number(m[1]) }],
  },
  {
    pattern: `(${MONTH})\\s*(\\d{1,2})${ORDINAL},?\\s+(${YEAR})`,
    read: (m) => [{ year: Number(m[3]), month: monthNumber(m[1]), day: Number(m[2]) }],
  },
  { pattern: `(${MONTH})${GAP}(${YEAR})`, read: (m) => [{ year: Number(m[2]), month: monthNumber(m[1]) }] },
  { pattern: `(${YEAR})[\\s,-]+(${MONTH})(?!\\s*\\d)`, read: (m) => [{ year: Number(m[1]), month: monthNumber(m[2]) }] },
  {
    pattern: `${NUMERIC_START}((?:19|20)\\d\\d)([-/.])(\\d{1,2})\\2(\\d{1,2})${NUMERIC_END}`,
    read: (m) => (validMonth(Number(m[3])) ? [{ year: Number(m[1]), month: Number(m[3]), day: Number(m[4]) }] : []),
  },
  {
    // Day first or month first: both readings count when both are possible.
    pattern: `${NUMERIC_START}(\\d{1,2})([-/.])(\\d{1,2})\\2((?:19|20)\\d\\d)${NUMERIC_END}`,
    read: (m) => {
      const [a, b, year] = [Number(m[1]), Number(m[3]), Number(m[4])];
      return [
        ...(validMonth(b) ? [{ year, month: b, day: a }] : []),
        ...(validMonth(a) && a !== b ? [{ year, month: a, day: b }] : []),
      ];
    },
  },
  {
    pattern: `${NUMERIC_START}(\\d{1,2})\\s?[-/.]\\s?((?:19|20)\\d\\d)${NUMERIC_END}`,
    read: (m) => (validMonth(Number(m[1])) ? [{ year: Number(m[2]), month: Number(m[1]) }] : []),
  },
  {
    pattern: `${NUMERIC_START}((?:19|20)\\d\\d)[-/](\\d{2})${NUMERIC_END}`,
    read: (m) => {
      const [year, second] = [Number(m[1]), Number(m[2])];
      const out: Omit<DateFact, "start" | "end">[] = [];
      if (validMonth(second)) out.push({ year, month: second });
      // "2019-21" is a range of years
      if (second > year % 100) out.push({ year }, { year: Math.floor(year / 100) * 100 + second });
      return out;
    },
  },
  { pattern: `(${SURE_MONTH})[\\s/'-]{1,2}(\\d{2})(?![\\d%]|[.,:]\\d)`, read: (m) => [{ year: fullYear(m[2]), month: monthNumber(m[1]) }] },
  {
    pattern: `(?<!\\d)(\\d{1,2})\\s+de\\s+(${MONTH})`,
    read: (m) => [{ month: monthNumber(m[2]), day: Number(m[1]) }],
  },
];

/** "03/21". Only trusted in a date field, or in a source with a leading zero: "3/12" may be a score. */
const shortNumeric: Rule = {
  pattern: `${NUMERIC_START}(0\\d|1[0-2])[-/](\\d{2})${NUMERIC_END}`,
  read: (m) => (validMonth(Number(m[1])) ? [{ year: fullYear(m[2]), month: Number(m[1]) }] : []),
};
const shortNumericZero: Rule = { ...shortNumeric, pattern: shortNumeric.pattern.replace("(0\\d|1[0-2])", "(0\\d)") };

/** Dates that say more than a bare year. Returns the text with them blanked out. */
export function extractDates(folded: string, dateField = false): { dates: DateFact[]; rest: string } {
  const dates: DateFact[] = [];
  let rest = folded;
  for (const rule of [...rules, dateField ? shortNumeric : shortNumericZero]) {
    for (const m of [...rest.matchAll(new RegExp(rule.pattern, "g"))]) {
      const found = rule.read(m as RegExpExecArray);
      if (found.length === 0) continue;
      const end = m.index + m[0].length;
      dates.push(...found.map((date) => ({ ...date, start: m.index, end })));
      rest = mask(rest, m.index, end);
    }
  }
  return { dates, rest };
}

const bareYear = new RegExp(`(?<![\\da-z$\u20ac\u00a3]|\\d[.,])${YEAR}`, "g");

export function extractYears(folded: string): DateFact[] {
  return [...folded.matchAll(bareYear)].map((m) => ({ start: m.index, end: m.index + 4, year: Number(m[0]) }));
}

export function mentionsMonth(text: string): number[] {
  return [...fold(text).matchAll(new RegExp(MONTH, "g"))].map((m) => monthNumber(m[0]));
}
