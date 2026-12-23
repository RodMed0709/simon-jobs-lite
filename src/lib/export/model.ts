import type { Cv, Lang, SectionRef } from "../cv/schema";
import { customOf, sectionTitle } from "../cv/sections";
import { ExportError } from "./errors";

/** What both renderers print: clean text, no empty parts, sections already in order. */
export type CvModel = {
  lang: Lang;
  name: string;
  headline: string;
  contact: Contact[];
  sections: Section[];
};
export type Contact = { text: string; href?: string };
/** Between two contact details, in every format. */
export const CONTACT_SEPARATOR = "  |  ";
export type Entry = { title: string; subtitle: string; place: string; dates: string; paragraphs: string[]; bullets: string[] };
export type Section = { key: SectionRef; heading: string } & (
  | { kind: "text"; paragraphs: string[] }
  | { kind: "entries"; entries: Entry[] }
  /** One line each: a certification, or a labelled group of skills. */
  | { kind: "lines"; lines: Line[] }
  /** Short items that share one line. */
  | { kind: "inline"; items: string[] }
);
export type Line = { label: string; separator: string; text: string; dates: string };

export function buildModel(cv: Cv): CvModel {
  const { person } = cv;
  const contact: Contact[] = [
    { text: line(person.email), href: emailHref(line(person.email)) },
    { text: line(person.phone) },
    { text: line(person.location) },
    ...person.links.map((link) => ({ text: line(link).replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""), href: webHref(line(link)) })),
  ];
  return {
    lang: cv.lang,
    name: line(person.name),
    headline: line(person.headline),
    contact: contact.filter((c) => c.text),
    sections: [...new Set(cv.sectionOrder)].flatMap((key) => buildSection(cv, key) ?? []),
  };
}

function buildSection(cv: Cv, key: SectionRef): Section | null {
  const heading = line(sectionTitle(cv, key));
  switch (key) {
    case "summary": {
      const text = paragraphs(cv.summary);
      return text.length ? { key, heading, kind: "text", paragraphs: text } : null;
    }
    case "experience":
      return entrySection(key, heading, cv.experience.map((e) =>
        entry({ title: e.role, subtitle: e.company, place: e.location, start: e.start, end: e.end, bullets: e.bullets }),
      ));
    case "education":
      return entrySection(key, heading, cv.education.map((e) =>
        entry({ title: e.degree, subtitle: e.school, start: e.start, end: e.end, details: e.details }),
      ));
    case "certifications":
      return lineSection(key, heading, cv.certifications.map((c) => labelled(line(c.name), ", ", line(c.issuer), line(c.date))));
    case "skills":
      return lineSection(key, heading, cv.skills.map((g) => {
        const items = g.items.map(line).filter(Boolean).join(", ");
        // A group name with nothing in it says nothing.
        return labelled(items ? line(g.label).replace(/\s*:$/, "") : "", ": ", items, "");
      }));
    case "languages": {
      const items = cv.languages
        .filter((l) => line(l.name))
        .map((l) => {
          const [name, level] = [line(l.name), line(l.level)];
          if (!level) return name;
          return level.includes("(") ? `${name}, ${level}` : `${name} (${level})`;
        });
      return items.length ? { key, heading, kind: "inline", items } : null;
    }
    default:
      return entrySection(key, heading, (customOf(cv, key)?.entries ?? []).map((e) =>
        entry({ title: e.title, subtitle: e.subtitle, place: e.location, start: e.start, end: e.end, bullets: e.bullets }),
      ));
  }
}

function entrySection(key: SectionRef, heading: string, entries: Entry[]): Section | null {
  const filled = entries.filter((e) => e.title || e.dates || e.place || e.paragraphs.length || e.bullets.length);
  return filled.length ? { key, heading, kind: "entries", entries: filled } : null;
}

function lineSection(key: SectionRef, heading: string, lines: Line[]): Section | null {
  const filled = lines.filter((l) => l.label || l.text || l.dates);
  return filled.length ? { key, heading, kind: "lines", lines: filled } : null;
}

function labelled(label: string, separator: string, text: string, dates: string): Line {
  return { label, separator: label && text ? separator : "", text, dates };
}

function entry(raw: {
  title: string;
  subtitle: string;
  place?: string;
  start: string;
  end: string;
  details?: string;
  bullets?: string[];
}): Entry {
  const title = line(raw.title);
  const subtitle = line(raw.subtitle);
  return {
    // Without a role, the company leads the entry.
    title: title || subtitle,
    subtitle: title ? subtitle : "",
    place: line(raw.place ?? ""),
    dates: [line(raw.start), line(raw.end)].filter(Boolean).join(" – "),
    paragraphs: paragraphs(raw.details ?? ""),
    // The renderer draws the bullet, so one typed by the person would show twice.
    bullets: (raw.bullets ?? []).map((b) => line(b).replace(/^[•●▪◦‣·*–—-]\s+/, "")).filter(Boolean),
  };
}

/** Drops what neither XML nor a font can hold: control characters, lone surrogates, invisible marks. */
function clean(text: string): string {
  return text
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b\u2060\ufeff\ufffe\uffff]/g, "")
    .replace(/\p{Cs}/gu, "")
    .normalize("NFC");
}

function line(text: string): string {
  return clean(text).replace(/\s+/g, " ").trim();
}

function paragraphs(text: string): string[] {
  return clean(text).split("\n").map(line).filter(Boolean);
}

function emailHref(email: string): string | undefined {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? `mailto:${email}` : undefined;
}

function webHref(link: string): string | undefined {
  if (/^https?:\/\/\S+$/i.test(link)) return link;
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(link) ? `https://${link}` : undefined;
}

/**
 * Leaves out symbols the font cannot draw, such as emoji. A missing letter or digit is part of a
 * name or a fact, so that stops the export instead of printing an empty box.
 */
export function keepPrintable(model: CvModel, canDraw: (char: string) => boolean): CvModel {
  const missing = new Set<string>();
  const fix = (text: string) => {
    let dropped = false;
    const kept = Array.from(text, (char) => {
      if (/\s/.test(char) || canDraw(char)) return char;
      if (/[\p{L}\p{M}\p{N}]/u.test(char) && !/\p{Variation_Selector}/u.test(char)) missing.add(char);
      dropped = true;
      return "";
    }).join("");
    return dropped ? kept.replace(/\s+(?=[,.;:)]|\s|$)/g, "").trim() : text;
  };
  const walk = <V>(value: V, key = ""): V => {
    if (typeof value === "string") return (key === "href" ? value : fix(value)) as V;
    if (Array.isArray(value)) return value.map((v) => walk(v)) as V;
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, k)])) as V;
    }
    return value;
  };
  const out = walk(model);
  if (missing.size) throw new ExportError("unsupported_characters", [...missing].join(""));
  return out;
}
