import type { Lang } from "../cv/schema";
import { readsSpelled, readSpelled } from "./spelled";

export type Unit = "percent" | "money";
export type Quantity = {
  start: number;
  end: number;
  /** More than one reading when the notation is ambiguous: "1.200" is 1200 or 1.2. */
  values: number[];
  unit?: Unit;
  /** "mxn", "usd", "eur", "gbp", or "$" when the text does not say which. */
  currency?: string;
  ordinal: boolean;
  /** "un", "one": a word that is usually an article, not a figure. */
  article: boolean;
  /** Nothing is being counted right after it: "20", "unos 20 más o menos", but not "20 personas". */
  open: boolean;
  scale: number;
};

const units: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
};
const teens: Record<string, number> = {
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26,
  veintisiete: 27, veintiocho: 28, veintinueve: 29, docena: 12, dozen: 12,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const tens: Record<string, number> = {
  veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const hundreds: Record<string, number> = { cien: 100, ciento: 100, quinientos: 500, quinientas: 500, setecientos: 700, setecientas: 700, novecientos: 900, novecientas: 900 };
for (const [stem, value] of [["dosc", 200], ["tresc", 300], ["cuatroc", 400], ["seisc", 600], ["ochoc", 800]] as const) {
  hundreds[`${stem}ientos`] = value;
  hundreds[`${stem}ientas`] = value;
}
const ordinalWords: Record<string, number> = {
  primer: 1, primero: 1, primera: 1, first: 1, segundo: 2, segunda: 2, second: 2, tercer: 3, tercero: 3, tercera: 3, third: 3,
  cuarto: 4, cuarta: 4, fourth: 4, quinto: 5, quinta: 5, fifth: 5,
};
/** Number words that are ordinary words in the other language. */
const onlyIn: Record<string, Lang> = { once: "es", dos: "es", ten: "en" };

const digits = new RegExp(
  [
    "\\d{1,3}(?:[,']\\d{3})+(?:\\.\\d+)?", // 1,200,000.50
    "[1-9]\\d{0,2}(?:[.']\\d{3})+(?:,\\d+)?", // 1.200.000,50
    "\\d{1,3}(?: \\d{3})* 000", // 1 200 000
    "\\d+(?:[.,]\\d+)?",
  ].map((pattern) => `${pattern}(?!\\d)`).join("|"),
  "y",
);

const connectorWords = new Set(
  ("a al y o e u de del en el la los las por para con mas menos aprox aproximadamente cada creo casi que se fue fueron era eran " +
    "or and of in the to from per by at on with about approximately more less i think was were so over around anual anuales mensual mensuales").split(" "),
);

/** The same for the languages that came later. Read only in a text in one of them: "die", "no" or "e" mean other things. */
const moreConnectors = new Set(
  ("et ou du des au aux les avec sur est environ und oder der die das dem den von mit bis fur im am pro als rund etwa ist war " +
    "e o os as do da dos das em no na nos nas com por di della dei dal alla per circa cerca il lo gli le ho sono foi era").split(" "),
);

/** `folded` must already have dates, phones, links and emails blanked out. */
export function extractQuantities(folded: string, lang: Lang | null): Quantity[] {
  const text = folded.replace(/\b(?:six|seis) sigma\b|\b24\s?\/\s?7\b|\b[23]d\b/g, (m) => ";".repeat(m.length));
  const found: Quantity[] = [];
  const token = /[a-z0-9]+/g;
  let m: RegExpExecArray | null;
  while ((m = token.exec(text))) {
    // "HTML5", "Q3", "COVID-19": names, not figures.
    if (/^\d/.test(m[0]) && /[a-z]-$/.test(text.slice(Math.max(0, m.index - 2), m.index))) continue;
    const quantity = /^\d/.test(m[0]) ? readDigits(text, m.index, lang) : readWords(text, m.index, lang);
    if (!quantity) continue;
    finish(text, quantity, lang);
    found.push(quantity);
    token.lastIndex = Math.max(quantity.end, m.index + 1);
  }
  shareRangeUnits(text, found);
  return found;
}

function blank(start: number, end: number, values: number[]): Quantity {
  return { start, end, values, ordinal: false, article: false, open: false, scale: 1 };
}

function match(text: string, at: number, pattern: string): RegExpExecArray | null {
  const regex = new RegExp(pattern, "y");
  regex.lastIndex = at;
  return regex.exec(text);
}

/** "12 500", as French writes it and the others may. In Spanish and English, two figures side by side. */
const spaced = /[1-9]\d{0,2}(?: \d{3})+(?:,\d+)?(?!\d)/y;

function readDigits(text: string, start: number, lang: Lang | null): Quantity | null {
  digits.lastIndex = start;
  spaced.lastIndex = start;
  const m = (readsSpelled(lang) && spaced.exec(text)) || digits.exec(text);
  if (!m) return null;
  const quantity = blank(start, start + m[0].length, readings(m[0]));

  // "3. Platz": the point is the ordinal.
  const isGermanOrdinal = lang === "de" && match(text, quantity.end, "\\. (?=platz|stelle|rang|jahr|semester|klasse|stock|preis)");
  if (isGermanOrdinal) return { ...quantity, ordinal: true, end: quantity.end + 1 };
  const ordinal = match(text, quantity.end, "\\.?(?:st|nd|rd|th|ere|eme|e|er|ro|ra|do|da|to|ta|\u00ba|\u00aa)(?![a-z0-9])");
  if (ordinal) {
    quantity.ordinal = true;
    quantity.end += ordinal[0].length;
    return quantity;
  }

  const hasCurrency = currencyBefore(text, start) !== null;
  const attached = match(text, quantity.end, "(mm|bn|k|m|b)(?![a-z0-9])");
  if (attached) {
    const scale = { k: 1e3, m: 1e6, mm: 1e6, b: 1e9, bn: 1e9 }[attached[1]]!;
    const plain = quantity.values;
    applyScale(quantity, scale);
    // "50 m" may be metres and "50 mm" millimetres.
    if (!hasCurrency && attached[1].startsWith("m")) quantity.values = [...quantity.values, ...plain];
    quantity.end += attached[0].length;
  }
  let word: RegExpExecArray | null;
  while ((word = match(text, quantity.end, "\\s?(mil|thousand|millones|millon|millions|million|billion|mdp|mdd|mille|mila|milliers|tausend|tsd|millionen|mio|milhoes|milhao|milioni|milione|milliards?|milliarden?|mrd|miliard[oi]|bilh(?:oes|ao))(?![a-z0-9])"))) {
    applyScale(quantity, scaleOf(word[1]));
    quantity.end += word[0].length;
    if (word[1] === "mdp" || word[1] === "mdd") {
      quantity.unit = "money";
      quantity.currency = word[1] === "mdp" ? "mxn" : "usd";
    }
  }
  // "2 millones 500 mil"
  const remainder = quantity.scale === 1e6 && match(text, quantity.end, " (\\d{1,3}) (?:mil|thousand)(?![a-z0-9])");
  if (remainder) {
    quantity.values = quantity.values.map((value) => value + Number(remainder[1]) * 1e3);
    quantity.end += remainder[0].length;
  }
  return quantity;
}

const scaleOf = (word: string) => (/^(?:mil|mille|mila|milliers|thousand|tausend|tsd)$/.test(word) ? 1e3 : /^(?:billion|milliard|mrd|miliard|bilh)/.test(word) ? 1e9 : 1e6);

function applyScale(quantity: Quantity, scale: number) {
  quantity.values = quantity.values.map((value) => value * scale);
  quantity.scale *= scale;
}

function readings(raw: string): number[] {
  if (/^\d{1,3}(?:[,' ]\d{3})+(?:\.\d+)?$/.test(raw)) return [Number(raw.replace(/[,' ]/g, ""))];
  if (/ /.test(raw)) return [Number(raw.replace(/ /g, "").replace(",", "."))];
  if (/^[1-9]\d{0,2}(?:[.']\d{3})+(?:,\d+)?$/.test(raw)) {
    const grouped = Number(raw.replace(/[.']/g, "").replace(",", "."));
    return /^\d+\.\d{3}$/.test(raw) ? [grouped, Number(raw)] : [grouped];
  }
  return [Number(raw.replace(",", "."))];
}

function readWords(text: string, start: number, lang: Lang | null): Quantity | null {
  if (readsSpelled(lang)) {
    const spelled = readSpelled(text, start, lang);
    return spelled && { ...blank(start, spelled.end, [spelled.value]), scale: spelled.scale, article: spelled.isArticle };
  }
  const half = match(text, start, "(?:medio millon|half a million)(?![a-z])");
  if (half) return { ...blank(start, start + half[0].length, [500_000]), scale: 1e6 };

  const next = (at: number) => match(text, at, "[a-z]+(?![a-z0-9])")?.[0];
  const known = (word: string | undefined, table: Record<string, number>): word is string =>
    word !== undefined && Object.hasOwn(table, word) && !(onlyIn[word] && lang && onlyIn[word] !== lang);

  const first = next(start);
  if (known(first, ordinalWords)) return { ...blank(start, start + first.length, [ordinalWords[first]]), ordinal: true };

  let total = 0;
  let thousands = 0;
  let current = 0;
  let scale = 1;
  let count = 0;
  let last = "";
  let end = start;
  let at = start;
  for (;;) {
    let word = next(at);
    if (count > 0 && (word === "y" || word === "and")) {
      const after = match(text, at, "(?:y|and)\\s+")?.[0].length;
      if (!after) break;
      const following = next(at + after);
      const tensThenUnit = word === "y" && known(following, units) && current % 100 >= 30 && current % 10 === 0;
      const afterHundred = word === "and" && (last === "hundred" || last === "thousand");
      if (!tensThenUnit && !afterHundred) break;
      at += after;
      word = following;
    }
    const rest = current % 100;
    if (known(word, units) && (rest === 0 || (rest >= 20 && rest % 10 === 0)) && (current > 0 || count === 0 || last in scales)) current += units[word];
    else if ((known(word, teens) || known(word, tens)) && rest === 0) current += teens[word] ?? tens[word];
    else if (known(word, hundreds) && current === 0) current = hundreds[word];
    else if (word === "hundred" && current < 100) current = (current || 1) * 100;
    else if ((word === "mil" || word === "thousand") && thousands === 0 && (current > 0 || count === 0)) {
      thousands = (current || 1) * 1e3;
      current = 0;
      scale = Math.max(scale, 1e3);
    } else if (word && /^mill(?:on|ones|ion|ions)$/.test(word) && total === 0 && (current + thousands > 0 || (count === 0 && /on$/.test(word)))) {
      total = (thousands + current || 1) * 1e6;
      thousands = 0;
      current = 0;
      scale = 1e6;
    } else break;
    count++;
    last = word!;
    end = at + word!.length;
    const gap = match(text, end, "[ \\n-]");
    if (!gap) break;
    at = end + 1;
  }
  if (count === 0) return null;
  const quantity = { ...blank(start, end, [total + thousands + current]), scale };
  quantity.article = count === 1 && units[last] === 1;
  return quantity;
}
const scales = { hundred: 1, mil: 1, thousand: 1, million: 1, millon: 1, millones: 1, millions: 1 };

function currencyBefore(text: string, start: number): { start: number; code: string } | null {
  const m = /(us\$|mx\$|r\$|chf|brl|usd ?\$?|mxn ?\$?|eur|gbp|\$|\u20ac|\u00a3) ?$/.exec(text.slice(Math.max(0, start - 8), start));
  return m ? { start: start - m[0].length, code: currencyCode(m[1]) } : null;
}

function currencyCode(raw: string): string {
  if (/^r\$|brl|reais/.test(raw)) return "brl";
  if (/chf|franken/.test(raw)) return "chf";
  if (/^us|dol|dollar/.test(raw)) return "usd";
  if (/^mx|peso|m\.n/.test(raw)) return "mxn";
  if (/eur|\u20ac/.test(raw)) return "eur";
  if (/gbp|\u00a3|pound|libra/.test(raw)) return "gbp";
  return "$";
}

function finish(text: string, quantity: Quantity, lang: Lang | null) {
  const before = currencyBefore(text, quantity.start);
  if (before) {
    quantity.unit = "money";
    quantity.currency = before.code;
    quantity.start = before.start;
  }
  const percent = match(text, quantity.end, "\\s?(?:%|por ?ciento|per ?cent|pct|pour ?cent|prozent|por ?cento|per ?cento)(?![a-z])");
  if (percent) {
    quantity.unit = "percent";
    quantity.end += percent[0].length;
  }
  const money = match(text, quantity.end, "\\s?(?:(?:de|of|di|d') ?)?(pesos|dolares|dollars|euros|pounds|libras|mxn|usd|eur|gbp|m\\.n\\.|\u20ac|euro|dollari|reais|brl|chf|franken)(?![a-z])");
  if (money && !percent) {
    quantity.unit = "money";
    quantity.currency = currencyCode(money[1]);
    quantity.end += money[0].length;
  }
  const following = match(text, quantity.end, "\\+?[ ,]*([a-z]+)?");
  const word = text[quantity.end] === "," ? undefined : following?.[1];
  quantity.open = word === undefined || connectorWords.has(word) || (readsSpelled(lang) && moreConnectors.has(word));
}

/** "10-15%", "5 a 10 mil", "$5-10": the unit written once belongs to both ends. */
function shareRangeUnits(text: string, found: Quantity[]) {
  for (let i = 0; i + 1 < found.length; i++) {
    const [a, b] = [found[i], found[i + 1]];
    if (!/^\s?(?:-|a|to|o|or|y|and|bis|et|und|ou|oder|e)\s?$/.test(text.slice(a.end, b.start))) continue;
    if (!a.unit && b.unit) [a.unit, a.currency] = [b.unit, b.currency];
    else if (!b.unit && a.unit === "money") [b.unit, b.currency] = [a.unit, a.currency];
    if (a.scale === 1 && b.scale > 1) a.values = [...a.values, ...a.values.map((value) => value * b.scale)];
  }
}

/** Does the figure the person gave (`given`) back the one in the CV (`claim`)? */
export function backs(given: Quantity, claim: Quantity, isBareAnswer: boolean): boolean {
  const sameValue = claim.values.some((a) => given.values.some((b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a))));
  if (!sameValue) return false;
  if (claim.ordinal) return given.ordinal || isBareAnswer;
  // "segundo" does not back "2 equipos", but "3er lugar" backs "lugar 3".
  if (given.ordinal && !claim.open) return false;
  if (given.unit === claim.unit) {
    if (claim.unit !== "money" || given.currency === claim.currency) return true;
    const pair = [given.currency, claim.currency];
    return pair.includes("$") && !["eur", "gbp", "brl", "chf"].some((code) => pair.includes(code));
  }
  // "¿Qué porcentaje?" "Como 20": the unit was in the question.
  if (!given.unit && isBareAnswer && given.open) return true;
  if (claim.unit === "percent" || given.unit === "percent") return false;
  // One side dropped the currency sign: fine for large amounts, unless the figure counts something else.
  return claim.values.some((value) => value >= 1000) && (given.unit ? claim.open : given.open);
}
