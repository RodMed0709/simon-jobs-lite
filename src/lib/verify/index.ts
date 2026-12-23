import type { Flag, Sources } from "../cv/contracts";
import type { Cv } from "../cv/schema";
import { extractContact, extractPhones, hasEmail, hasLink, hasPhone, indexContact, type ContactIndex } from "./contact";
import { extractDates, extractYears, mentionsMonth, type DateFact } from "./dates";
import { hasHeadline, hasOrganization, hasTitle, indexNames, type NameIndex } from "./names";
import { backs, extractQuantities, type Quantity } from "./numbers";
import { clean, fold, guessLike, mask, words } from "./text";

/**
 * Facts in the CV that nobody gave: figures, dates, organizations, titles and
 * contact details that appear neither in the file, nor in what the person
 * said, nor among the values they confirmed. No model involved.
 *
 * What it cannot see, by design: it looks for the value, not for what was said
 * about it. A number the person denied ("no eran 40") counts as given, and so
 * does a real figure moved to another job. A job ad pasted with its button never
 * gets here; one sent as a normal message, after saying it is not an ad, does.
 */
export function findUnsupported(cv: Cv, sources: Sources): Flag[] {
  const given: Source[] = [
    ...[sources.file, ...sources.confirmed].map((text) => indexSource(text, false, cv.lang)),
    ...sources.said.map((text) => indexSource(text, true, cv.lang)),
  ];
  const confirmed = new Set(sources.confirmed.map(normalize));
  const flags = new Map<string, Flag>();

  const flag = (path: string, kind: Flag["kind"], raw: string) => {
    const value = raw.trim();
    if (!value || confirmed.has(normalize(value))) return;
    const id = `${path}|${kind}|${normalize(value)}`;
    if (!flags.has(id)) flags.set(id, { id, path, kind, value });
  };
  const checkName = (path: string, kind: "organization" | "title", value: string, supports: (index: NameIndex) => boolean) => {
    if (words(value) && !given.some((source) => supports(source.names))) flag(path, kind, value);
  };
  const checkTitle = (path: string, value: string) => checkName(path, "title", value, (names) => hasTitle(names, value, cv.lang));
  const checkOrganization = (path: string, value: string) => checkName(path, "organization", value, (names) => hasOrganization(names, value));

  const checkDates = (path: string, text: string, dates: DateFact[]) => {
    // Several readings of one span ("03/04/2021"): any of them will do.
    for (const span of new Set(dates.map((date) => `${date.start}-${date.end}`))) {
      const readings = dates.filter((date) => `${date.start}-${date.end}` === span);
      if (!readings.some((date) => given.some((source) => hasDate(source, date)))) {
        flag(path, "date", text.slice(readings[0].start, readings[0].end));
      }
    }
  };
  const checkDateField = (path: string, value: string) => {
    const text = clean(value);
    const { dates, rest } = extractDates(fold(text), true);
    const all = [...dates, ...extractYears(rest)];
    checkDates(path, text, all);
    if (all.length > 0) return;
    const months = mentionsMonth(text);
    const unknownMonth = months.some((month) => !given.some((source) => source.dates.some((d) => d.month === month) || source.months.includes(month)));
    const looseDigits = /\d/.test(text) && !given.some((source) => ` ${source.words} `.includes(` ${words(text)} `));
    if (unknownMonth || looseDigits) flag(path, "date", text);
  };
  const checkText = (path: string, value: string) => {
    if (!value.trim()) return;
    const text = clean(value);
    const facts = readFacts(text, cv.lang);
    checkDates(path, text, facts.dates);
    for (const email of facts.emails) {
      if (!given.some((source) => hasEmail(source.contact, email.text))) flag(path, "contact", text.slice(email.start, email.end));
    }
    for (const url of facts.urls) {
      // "Booking.com" in a sentence is a company; a path or protocol makes it a link.
      const isLink = /^(?:https?:|www\.)|\//.test(url.text);
      if (isLink && !given.some((source) => hasLink(source.contact, url.text))) flag(path, "contact", text.slice(url.start, url.start + url.text.length));
    }
    for (const phone of facts.phones) {
      if (!given.some((source) => hasPhone(source.contact, phone.text))) flag(path, "contact", text.slice(phone.start, phone.end));
    }
    for (const quantity of facts.quantities) {
      if (quantity.article) continue;
      // Without digits, "first" and "segundo" are ordinary words.
      const raw = text.slice(quantity.start, quantity.end);
      if (quantity.ordinal && !/\d/.test(raw)) continue;
      if (!hasQuantity(given, quantity)) flag(path, "number", raw);
    }
  };

  const { person } = cv;
  checkText("person.headline", person.headline);
  checkName("person.headline", "title", person.headline, (names) => hasHeadline(names, person.headline, cv.lang));
  for (const email of person.email.split(/[\s,;/|]+/).filter(Boolean)) {
    if (!given.some((source) => hasEmail(source.contact, fold(email)))) flag("person.email", "contact", email);
  }
  for (const phone of person.phone.split(/[/|,;]/)) {
    if (!given.some((source) => hasPhone(source.contact, phone)) && /\d/.test(phone)) flag("person.phone", "contact", phone);
  }
  person.links.forEach((link, i) => {
    const urls = extractContact(fold(link)).urls;
    const targets = urls.length > 0 ? urls.map((url) => url.text) : [link.trim()];
    if (targets.some((target) => target && !given.some((source) => hasLink(source.contact, target)))) flag(`person.links.${i}`, "contact", link);
  });

  checkText("summary", cv.summary);
  for (const item of cv.experience) {
    const path = `experience.${item.id}`;
    checkTitle(`${path}.role`, item.role);
    checkOrganization(`${path}.company`, item.company);
    checkDateField(`${path}.start`, item.start);
    checkDateField(`${path}.end`, item.end);
    item.bullets.forEach((bullet, i) => checkText(`${path}.bullets.${i}`, bullet));
  }
  for (const item of cv.education) {
    const path = `education.${item.id}`;
    checkTitle(`${path}.degree`, item.degree);
    checkOrganization(`${path}.school`, item.school);
    checkDateField(`${path}.start`, item.start);
    checkDateField(`${path}.end`, item.end);
    checkText(`${path}.details`, item.details);
  }
  for (const item of cv.certifications) {
    const path = `certifications.${item.id}`;
    checkTitle(`${path}.name`, item.name);
    checkOrganization(`${path}.issuer`, item.issuer);
    checkDateField(`${path}.date`, item.date);
  }
  for (const group of cv.skills) group.items.forEach((skill, i) => checkText(`skills.${group.id}.items.${i}`, skill));
  for (const item of cv.languages) checkText(`languages.${item.id}.level`, item.level);

  // A title says what kind of thing follows, so only its figures and dates are facts.
  for (const [key, title] of Object.entries(cv.headings)) checkText(`headings.${key}`, title);
  for (const section of cv.custom) {
    checkText(`custom.${section.id}.title`, section.title);
    for (const item of section.entries) {
      const path = `custom.${section.id}.entries.${item.id}`;
      checkTitle(`${path}.title`, item.title);
      checkOrganization(`${path}.subtitle`, item.subtitle);
      checkDateField(`${path}.start`, item.start);
      checkDateField(`${path}.end`, item.end);
      item.bullets.forEach((bullet, i) => checkText(`${path}.bullets.${i}`, bullet));
    }
  }

  return [...flags.values()];
}

type Source = {
  words: string;
  names: NameIndex;
  contact: ContactIndex;
  dates: DateFact[];
  months: number[];
  quantities: Quantity[];
  /** A short chat reply, where the unit was probably in the question. */
  isBareAnswer: boolean;
};

function indexSource(source: string, isChat: boolean, cvLang: Cv["lang"]): Source {
  // "1. Ventas", "Página 2 de 3": layout, not figures.
  const text = clean(source).replace(/^[ \t]*\d{1,2}[.)](?=\s)|\b(?:p[a\u00e1]gina|page|seite)\s+\d+(?:\s+(?:de|of|von|di|sur)\s+\d+)?/gim, (m) => ";".repeat(m.length));
  const plain = words(source);
  const facts = readFacts(text, guessLike(source, cvLang));
  return {
    words: plain,
    names: indexNames(source, cvLang),
    contact: indexContact(source),
    dates: facts.dates,
    months: mentionsMonth(text),
    quantities: facts.quantities,
    isBareAnswer: isChat && plain.split(" ").length <= 6,
  };
}

/** Splits a text into kinds of facts; each step hides what it took, so a phone never backs a figure. */
function readFacts(text: string, lang: Cv["lang"] | null) {
  const { emails, urls, rest: noContact } = extractContact(fold(text));
  const { dates, rest: noDates } = extractDates(noContact);
  const phones = extractPhones(noDates);
  let rest = noDates;
  for (const phone of phones) rest = mask(rest, phone.start, phone.end);

  const quantities = extractQuantities(rest, lang);
  const years = extractYears(rest).filter((year) => {
    const quantity = quantities.find((q) => q.start <= year.start && q.end >= year.end);
    // "2000 clientes" and "2000 pesos" are figures; "en 2020 coordiné" is a year.
    const afterPreposition = /(?:^|[^a-z])(?:en|in|since|desde|de|del|of|from|hasta|until|to|a|-|seit|bis|ab|im|von|jahr|depuis|du|au|annee|em|ate|nel|dal|anno)\s*$/.test(rest.slice(0, year.start));
    const isFigure = quantity && (quantity.unit || quantity.scale > 1 || (!quantity.open && !afterPreposition));
    if (!isFigure && quantity) quantities.splice(quantities.indexOf(quantity), 1);
    return !isFigure;
  });
  return { emails, urls, phones, dates: [...dates, ...years], quantities };
}

function hasDate(source: Source, claim: DateFact): boolean {
  const inDates = source.dates.some(
    (date) =>
      (claim.year === undefined || date.year === claim.year) &&
      (claim.month === undefined || date.month === claim.month) &&
      (claim.day === undefined || date.day === claim.day),
  );
  if (inDates) return true;
  return claim.month === undefined && source.quantities.some((q) => !q.unit && q.values.includes(claim.year!));
}

function hasQuantity(given: Source[], claim: Quantity): boolean {
  return given.some(
    (source) =>
      source.quantities.some((quantity) => backs(quantity, claim, source.isBareAnswer)) ||
      // "2,020 clientes" when the file says "2020" next to something we read as a year.
      (!claim.unit && !claim.open && claim.values.some((value) => value >= 1940 && value < 2050 && source.dates.some((d) => d.year === value && d.month === undefined))),
  );
}

function normalize(value: string): string {
  return fold(value).replace(/\s+/g, " ").trim();
}
