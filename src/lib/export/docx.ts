import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  ShadingType,
  Paragraph,
  TabStopType,
  TextRun,
  type IParagraphOptions,
  type ParagraphChild,
} from "docx";
import type { Cv } from "../cv/schema";
import { buildModel, type CvModel, type Entry, type Section } from "./model";
import { tint, type CvAccent, type CvStyle } from "./styles";

/** Distances in twentieths of a point; font sizes in half points. */
const PAGE = { width: 12240, height: 15840 };
const BULLETS = "cv-bullets";

type Theme = {
  font: string;
  /** Name and headings; the body font when left out. */
  headingFont?: string;
  size: number;
  margin: number;
  center?: boolean;
  /** Left indent of everything under a section heading. */
  indent: number;
  line: number;
  sectionGap: number;
  name: { size: number; bold: boolean; color: string };
  headline: { size: number; italics: boolean; color: string };
  heading: { size: number; bold: boolean; color: string };
  headingBorder?: IParagraphOptions["border"];
  title: { size: number };
  subtitle: { italics: boolean; color: string };
  place: { italics: boolean; color: string };
  dates: { size: number; color: string };
  bullet: string;
  /** Background of the name, headline and contact. */
  headerFill?: string;
  headerRule?: boolean;
};

const ink = "1B1B1B";
const grey = "5A5A5A";
const hex = (color: string) => color.slice(1).toUpperCase();

/** Fonts that ship with Word on Windows and Mac: the file stays small and looks the same on both. */
function docxTheme(style: CvStyle, accentColor: CvAccent): Theme {
  const accent = hex(accentColor);
  switch (style) {
    case "classic":
      return {
        font: "Georgia", size: 20, margin: 1240, center: true, indent: 0, line: 264, sectionGap: 260,
        name: { size: 48, bold: false, color: ink }, headline: { size: 23, italics: true, color: "444444" },
        heading: { size: 24, bold: true, color: ink },
        headingBorder: { bottom: { style: BorderStyle.SINGLE, size: 5, space: 2, color: "8A8A8A" } },
        title: { size: 21 }, subtitle: { italics: true, color: ink }, place: { italics: true, color: ink },
        dates: { size: 19, color: ink }, bullet: ink,
      };
    case "modern":
      return {
        font: "Calibri", size: 21, margin: 1080, indent: 0, line: 264, sectionGap: 260,
        name: { size: 52, bold: true, color: ink }, headline: { size: 25, italics: false, color: accent },
        heading: { size: 25, bold: true, color: accent },
        title: { size: 22 }, subtitle: { italics: false, color: ink }, place: { italics: false, color: grey },
        dates: { size: 20, color: grey }, bullet: accent,
      };
    case "minimal":
      return {
        font: "Calibri", headingFont: "Calibri Light", size: 20, margin: 1760, indent: 0, line: 288, sectionGap: 420,
        name: { size: 38, bold: false, color: ink }, headline: { size: 22, italics: false, color: grey },
        heading: { size: 21, bold: false, color: grey },
        title: { size: 20 }, subtitle: { italics: false, color: ink }, place: { italics: false, color: ink },
        dates: { size: 20, color: grey }, bullet: grey,
      };
    case "editorial":
      return {
        font: "Calibri", headingFont: "Georgia", size: 20, margin: 1040, indent: 2240, line: 264, sectionGap: 280,
        name: { size: 76, bold: false, color: ink }, headline: { size: 27, italics: true, color: accent },
        heading: { size: 27, bold: false, color: accent },
        title: { size: 21 }, subtitle: { italics: false, color: ink }, place: { italics: false, color: grey },
        dates: { size: 19, color: grey }, bullet: accent, headerRule: true,
      };
    case "color":
      return {
        font: "Calibri", size: 21, margin: 1080, indent: 0, line: 264, sectionGap: 280,
        name: { size: 56, bold: true, color: accent }, headline: { size: 25, italics: false, color: ink },
        heading: { size: 25, bold: true, color: ink },
        headingBorder: { left: { style: BorderStyle.SINGLE, size: 28, space: 6, color: accent } },
        title: { size: 22 }, subtitle: { italics: false, color: accent }, place: { italics: false, color: grey },
        dates: { size: 20, color: grey }, bullet: accent, headerFill: hex(tint(accentColor, 0.13)),
      };
  }
}

export async function renderDocx(cv: Cv, style: CvStyle, accent: CvAccent): Promise<Blob> {
  const theme = docxTheme(style, accent);
  const model = buildModel(cv);
  const headingFont = theme.headingFont ?? theme.font;
  const align = theme.center ? AlignmentType.CENTER : AlignmentType.LEFT;

  const document = new Document({
    title: model.name ? `CV - ${model.name}` : "CV",
    creator: model.name || "Simón Jobs Lite",
    lastModifiedBy: model.name || "Simón Jobs Lite",
    styles: {
      default: {
        document: {
          run: { font: theme.font, size: theme.size, color: ink, language: { value: model.lang === "es" ? "es-MX" : "en-US" } },
          paragraph: { spacing: { after: 50, line: theme.line } },
        },
        title: { run: { ...theme.name, font: headingFont }, paragraph: { alignment: align, spacing: { after: 40, line: 240 }, keepNext: true } },
        heading1: {
          run: { ...theme.heading, font: headingFont },
          paragraph: { spacing: { before: theme.sectionGap, after: 100 }, keepNext: true, keepLines: true },
        },
        heading2: {
          run: { ...theme.title, font: style === "editorial" ? headingFont : theme.font, bold: true, color: ink },
          paragraph: { indent: { left: theme.indent }, spacing: { before: 140, after: 20 }, keepNext: true, keepLines: true },
        },
        hyperlink: { run: { color: ink, underline: { type: "none" } } },
      },
      paragraphStyles: [
        {
          id: "CvHeadline", name: "CV Headline", basedOn: "Normal", next: "Normal",
          run: { ...theme.headline, font: headingFont }, paragraph: { alignment: align, spacing: { after: 80 } },
        },
        {
          id: "CvText", name: "CV Text", basedOn: "Normal", next: "CvText",
          paragraph: { indent: { left: theme.indent } },
        },
        {
          id: "CvContact", name: "CV Contact", basedOn: "Normal", next: "Normal",
          run: { size: 19 }, paragraph: { alignment: align, spacing: { after: 80 } },
        },
      ],
    },
    numbering: {
      config: [{
        reference: BULLETS,
        levels: [{
          level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: theme.indent + 260, hanging: 220 } }, run: { color: theme.bullet, font: theme.font } },
        }],
      }],
    },
    sections: [{
      properties: {
        page: { size: PAGE, margin: { top: 1000, bottom: 1000, left: theme.margin, right: theme.margin } },
      },
      children: [...header(model, theme), ...model.sections.flatMap((section) => sectionParagraphs(section, theme))],
    }],
  });
  return Packer.toBlob(document);
}

function header({ name, headline, contact }: CvModel, theme: Theme): Paragraph[] {
  const out: Paragraph[] = [];
  const fill = theme.headerFill;
  // Same border on every line, so Word draws them as one block; the border is the padding around the text.
  const edge = { style: BorderStyle.SINGLE, size: 4, space: 10, color: fill };
  const block: Partial<IParagraphOptions> = fill
    ? { shading: { type: ShadingType.CLEAR, fill }, border: { top: edge, bottom: edge, left: edge, right: edge } }
    : {};
  const rule: Partial<IParagraphOptions> = theme.headerRule
    ? { border: { bottom: { style: BorderStyle.SINGLE, size: 12, space: 8, color: ink } } }
    : {};
  if (name) out.push(new Paragraph({ ...block, heading: HeadingLevel.TITLE, children: [new TextRun(name)] }));
  if (headline) out.push(new Paragraph({ ...block, style: "CvHeadline", children: [new TextRun(headline)] }));
  if (contact.length) {
    const children = contact.flatMap((c, i): ParagraphChild[] => [
      ...(i > 0 ? [new TextRun("  |  ")] : []),
      c.href
        ? new ExternalHyperlink({ link: c.href, children: [new TextRun({ text: c.text, style: "Hyperlink" })] })
        : new TextRun(c.text),
    ]);
    out.push(new Paragraph({ ...block, ...rule, style: "CvContact", children }));
  }
  return out;
}

function sectionParagraphs(section: Section, theme: Theme): Paragraph[] {
  const heading = new Paragraph({
    heading: HeadingLevel.HEADING_1,
    border: theme.headingBorder,
    children: [new TextRun(section.heading)],
  });
  // The person can leave a section of their own without a title.
  return [...(section.heading ? [heading] : []), ...sectionBody(section, theme)];
}

function sectionBody(section: Section, theme: Theme): Paragraph[] {
  switch (section.kind) {
    case "text":
      return section.paragraphs.map((p) => new Paragraph({ style: "CvText", children: [new TextRun(p)] }));
    case "entries":
      return section.entries.flatMap((entry) => entryParagraphs(entry, theme));
    case "lines":
      return section.lines.map((l) =>
        new Paragraph({
          style: "CvText",
          ...datesTab(theme),
          keepLines: true,
          children: [new TextRun({ text: l.label, bold: true }), new TextRun(l.separator + l.text), ...datesRun(l.dates, l.label.length + l.text.length, theme)],
        }),
      );
    case "inline":
      return [new Paragraph({ style: "CvText", children: [new TextRun(section.items.join("  ·  "))] })];
  }
}

function entryParagraphs(entry: Entry, theme: Theme): Paragraph[] {
  const hasBody = entry.paragraphs.length + entry.bullets.length > 0;
  const out: Paragraph[] = [];
  // An entry can be only lines, such as a list of interests.
  if (entry.title || entry.dates) {
    out.push(new Paragraph({
      heading: HeadingLevel.HEADING_2,
      ...datesTab(theme),
      // The style keeps an entry with its text; with no text below there is nothing to keep it with.
      keepNext: hasBody || Boolean(entry.subtitle || entry.place),
      children: [new TextRun(entry.title), ...datesRun(entry.dates, entry.title.length, theme)],
    }));
  }
  if (entry.subtitle || entry.place) {
    out.push(new Paragraph({
      style: "CvText",
      keepNext: hasBody,
      children: [
        new TextRun({ text: entry.subtitle, ...theme.subtitle }),
        new TextRun({ text: (entry.subtitle && entry.place ? ", " : "") + entry.place, ...theme.place }),
      ],
    }));
  }
  out.push(...entry.paragraphs.map((p) => new Paragraph({ style: "CvText", children: [new TextRun(p)] })));
  out.push(...entry.bullets.map((b) =>
    new Paragraph({ numbering: { reference: BULLETS, level: 0 }, keepLines: true, children: [new TextRun(b)] }),
  ));
  return out;
}

function datesTab(theme: Theme): Pick<IParagraphOptions, "tabStops"> {
  return { tabStops: [{ type: TabStopType.RIGHT, position: PAGE.width - theme.margin * 2 }] };
}

/** Dates sit at the right margin, or on their own line when the text leaves no room for them. */
function datesRun(dates: string, length: number, theme: Theme): TextRun[] {
  if (!dates) return [];
  const below = dates.length > 32 || length > 62;
  return [new TextRun({ ...(below ? { text: dates, break: 1 } : { text: `\t${dates}` }), bold: false, ...theme.dates })];
}
