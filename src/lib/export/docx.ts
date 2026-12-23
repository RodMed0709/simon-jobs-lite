import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
  TextWrappingType,
  VerticalPositionRelativeFrom,
  type IParagraphOptions,
  type ParagraphChild,
} from "docx";
import type { Cv } from "../cv/schema";
import { localeOf } from "../lang";
import { buildModel, CONTACT_SEPARATOR, type CvModel, type Entry, type Section } from "./model";
import type { ExportPhoto } from "./photo";
import { PHOTO_SIZE, type CvAccent, type CvStyle } from "./styles";

/** Distances in twentieths of a point; font sizes in half points. */
const PAGE = { width: 12240, height: 15840 };
const BULLETS = "cv-bullets";

type Theme = {
  font: string;
  /** Name and headings; the body font when left out. */
  headingFont?: string;
  size: number;
  margin: { side: number; top: number };
  center?: boolean;
  line: number;
  /** Before a section heading, before an entry and after every line. */
  gap: { section: number; entry: number; line: number };
  name: { size: number; bold: boolean };
  headline: { size: number; color: string };
  contact: number;
  heading: { size: number; color: string };
  headingBorder?: IParagraphOptions["border"];
  title: number;
  subtitle: { italics: boolean };
  place: { italics: boolean; color: string };
  dates: { size: number; color: string };
  /** Line under the name and contact. */
  headerRule?: string;
};

const ink = "1B1B1B";
const grey = "5A5A5A";
const rule = (size: number, color: string, space = 1): IParagraphOptions["border"] => ({ bottom: { style: BorderStyle.SINGLE, size, space, color } });

/** The sizes of pdf-theme.ts, with fonts that ship with Word on Windows and Mac: the file stays small and looks the same on both. */
function docxTheme(style: CvStyle, accentColor: CvAccent): Theme {
  const accent = accentColor.slice(1).toUpperCase();
  switch (style) {
    case "harvard":
      return {
        font: "Cambria", size: 21, margin: { side: 1200, top: 960 }, center: true, line: 262, gap: { section: 200, entry: 120, line: 50 },
        name: { size: 40, bold: true }, headline: { size: 21, color: "000000" }, contact: 19,
        heading: { size: 24, color: "000000" }, headingBorder: rule(6, "000000"),
        title: 21, subtitle: { italics: true }, place: { italics: true, color: "000000" }, dates: { size: 21, color: "000000" },
      };
    case "ats":
      return {
        font: "Calibri", size: 21, margin: { side: 1160, top: 1000 }, line: 264, gap: { section: 250, entry: 140, line: 50 },
        name: { size: 40, bold: true }, headline: { size: 24, color: "000000" }, contact: 21,
        heading: { size: 26, color: "000000" },
        title: 21, subtitle: { italics: false }, place: { italics: false, color: "000000" }, dates: { size: 21, color: "000000" },
      };
    case "tech":
      return {
        font: "Calibri", size: 19, margin: { side: 800, top: 680 }, line: 245, gap: { section: 130, entry: 80, line: 24 },
        name: { size: 36, bold: true }, headline: { size: 21, color: ink }, contact: 18,
        heading: { size: 21, color: ink }, headingBorder: rule(5, "8A8A8A"),
        title: 19, subtitle: { italics: false }, place: { italics: false, color: grey }, dates: { size: 19, color: grey },
      };
    case "executive":
      return {
        font: "Calibri", headingFont: "Cambria", size: 21, margin: { side: 1360, top: 1200 }, line: 283, gap: { section: 290, entry: 200, line: 70 },
        name: { size: 56, bold: false }, headline: { size: 25, color: accent }, contact: 20,
        heading: { size: 27, color: accent },
        title: 22, subtitle: { italics: false }, place: { italics: false, color: grey }, dates: { size: 20, color: grey }, headerRule: accent,
      };
    case "photo":
      return {
        font: "Calibri", size: 20, margin: { side: 1080, top: 920 }, line: 264, gap: { section: 210, entry: 120, line: 50 },
        name: { size: 46, bold: true }, headline: { size: 25, color: accent }, contact: 19,
        heading: { size: 25, color: accent }, headingBorder: rule(5, "B9B9B9"),
        title: 21, subtitle: { italics: false }, place: { italics: false, color: grey }, dates: { size: 19, color: grey },
      };
  }
}

export async function renderDocx(cv: Cv, style: CvStyle, accent: CvAccent, photo?: ExportPhoto): Promise<Blob> {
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
          run: { font: theme.font, size: theme.size, color: ink, language: { value: localeOf[model.lang] } },
          paragraph: { spacing: { after: theme.gap.line, line: theme.line } },
        },
        title: { run: { ...theme.name, color: ink, font: headingFont }, paragraph: { alignment: align, spacing: { after: 40, line: 240 }, keepNext: true } },
        heading1: {
          run: { ...theme.heading, bold: true, font: headingFont },
          paragraph: { spacing: { before: theme.gap.section, after: 90 }, keepNext: true, keepLines: true },
        },
        heading2: {
          run: { size: theme.title, font: theme.font, bold: true, color: ink },
          paragraph: { spacing: { before: theme.gap.entry, after: 20 }, keepNext: true, keepLines: true },
        },
        hyperlink: { run: { color: ink, underline: { type: "none" } } },
      },
      paragraphStyles: [
        {
          id: "CvHeadline", name: "CV Headline", basedOn: "Normal", next: "Normal",
          run: theme.headline, paragraph: { alignment: align, spacing: { after: 80 } },
        },
        {
          id: "CvText", name: "CV Text", basedOn: "Normal", next: "CvText",
        },
        {
          id: "CvContact", name: "CV Contact", basedOn: "Normal", next: "Normal",
          run: { size: theme.contact }, paragraph: { alignment: align, spacing: { after: 80 } },
        },
      ],
    },
    numbering: {
      config: [{
        reference: BULLETS,
        levels: [{
          level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 260, hanging: 220 } }, run: { font: theme.font } },
        }],
      }],
    },
    sections: [{
      properties: {
        page: { size: PAGE, margin: { top: theme.margin.top, bottom: theme.margin.top, left: theme.margin.side, right: theme.margin.side } },
      },
      children: [...header(model, theme, style === "photo" ? photo : undefined), ...model.sections.flatMap((section) => sectionParagraphs(section, theme))],
    }],
  });
  return Packer.toBlob(document);
}

function header({ name, headline, contact }: CvModel, theme: Theme, photo?: ExportPhoto): Paragraph[] {
  const lines: IParagraphOptions[] = [];
  if (name) lines.push({ heading: HeadingLevel.TITLE, children: [new TextRun(name)] });
  if (headline) lines.push({ style: "CvHeadline", children: [new TextRun(headline)] });
  if (contact.length) {
    const children = contact.flatMap((c, i): ParagraphChild[] => [
      ...(i > 0 ? [new TextRun(CONTACT_SEPARATOR)] : []),
      c.href
        ? new ExternalHyperlink({ link: c.href, children: [new TextRun({ text: c.text, style: "Hyperlink" })] })
        : new TextRun(c.text),
    ]);
    lines.push({ style: "CvContact", border: theme.headerRule ? rule(10, theme.headerRule, 8) : undefined, children });
  }
  if (!photo) return lines.map((line) => new Paragraph(line));
  if (lines.length === 0) lines.push({ children: [] });
  return lines.map((line, i) => new Paragraph({
    ...line,
    // The photo floats at the right margin: the text leaves it room, and the last line pushes the first section below it.
    indent: { right: (PHOTO_SIZE + 20) * 20 },
    ...(i === lines.length - 1 ? { spacing: { after: photoSpace({ name, headline, contact }) } } : {}),
    children: i === 0 ? [photoRun(photo, name), ...(line.children ?? [])] : line.children,
  }));
}

/** Twentieths of a point left under a short header so nothing starts beside the photo. A line holds about 60 letters there. */
function photoSpace({ name, headline, contact }: Pick<CvModel, "name" | "headline" | "contact">): number {
  const wrapped = (text: string, letters: number, height: number) => Math.ceil(text.length / letters) * height;
  const text = wrapped(name, 32, 30) + wrapped(headline, 58, 21) + wrapped(contact.map((c) => c.text).join(CONTACT_SEPARATOR), 78, 15);
  return Math.max(80, (PHOTO_SIZE + 6 - text) * 20);
}

function photoRun(photo: ExportPhoto, name: string): ImageRun {
  const [head, data] = photo.src.split(",");
  const side = Math.round((PHOTO_SIZE * 96) / 72);
  return new ImageRun({
    // Word cannot round a picture from here, so it comes already cut, as a PNG.
    type: head.includes("png") ? "png" : "jpg",
    data: Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0)),
    transformation: { width: side, height: side },
    altText: { name: "Photo", title: name, description: name },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, align: HorizontalPositionAlign.RIGHT },
      verticalPosition: { relative: VerticalPositionRelativeFrom.MARGIN, offset: 0 },
      wrap: { type: TextWrappingType.NONE },
    },
  });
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
  return { tabStops: [{ type: TabStopType.RIGHT, position: PAGE.width - theme.margin.side * 2 }] };
}

/** Dates sit at the right margin, or on their own line when the text leaves no room for them. */
function datesRun(dates: string, length: number, theme: Theme): TextRun[] {
  if (!dates) return [];
  const below = dates.length > 32 || length > 62;
  return [new TextRun({ ...(below ? { text: dates, break: 1 } : { text: `\t${dates}` }), bold: false, ...theme.dates })];
}
