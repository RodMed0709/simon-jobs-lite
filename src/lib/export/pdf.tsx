import { Document, Font, Image, Link, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/types";
import type { ComponentProps, ReactNode } from "react";
import type { Cv } from "../cv/schema";
import { buildModel, CONTACT_SEPARATOR, keepPrintable, type CvModel, type Entry, type Line, type Section } from "./model";
import { allFaces, besidePhoto, pdfTheme, photoCorner, type FontFace, type PdfTheme } from "./pdf-theme";
import type { ExportPhoto } from "./photo";
import type { CvAccent, CvStyle } from "./styles";

let registered = false;

/** `fontBase` is an absolute URL in the browser and a folder in the tests. It ends in a slash. */
export async function renderPdf(cv: Cv, style: CvStyle, accent: CvAccent, fontBase: string, photo?: ExportPhoto): Promise<Blob> {
  if (!registered) {
    for (const { fontFamily, file, ...variant } of allFaces) Font.register({ family: fontFamily, src: fontBase + file, ...variant });
    registered = true;
  }
  const theme = pdfTheme(style, accent);
  const model = keepPrintable(buildModel(cv), await fontCoverage(theme.faces));
  return pdf(<CvDocument model={model} s={theme} photo={style === "photo" ? photo : undefined} />).toBlob();
}

/** Tells whether every face of the style can draw a character. */
async function fontCoverage(faces: FontFace[]): Promise<(char: string) => boolean> {
  await Promise.all(faces.map((f) => Font.load(f)));
  const fonts = faces.map((f) => Font.getFont(f)?.data);
  return (char) => fonts.every((font) => font?.hasGlyphForCodePoint(char.codePointAt(0) as number) ?? true);
}

const shared = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  rowMain: { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingRight: 14 },
  dates: { maxWidth: "42%", textAlign: "right" },
  bullet: { flexDirection: "row" },
  bulletMark: { width: 11 },
  /** Every detail is its own text, so a link goes to the next line whole. */
  contact: { flexDirection: "row", flexWrap: "wrap", rowGap: 1.5 },
  contactItem: { maxWidth: "100%" },
  bulletText: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
});

/**
 * No hyphenation: a hyphen added at a line end can reach an ATS as part of the word.
 * Only what could overflow a line is cut, without a hyphen, after punctuation when there is some.
 */
function splitLongWord(word: string) {
  if (word.length <= 30) return [word];
  const parts = word.match(/[^/.@_\-?&=]{1,12}[/.@_\-?&=]*|[/.@_\-?&=]+/gu) ?? [word];
  return parts.map((string) => ({ string, hyphen: null }));
}

function T(props: ComponentProps<typeof Text>) {
  return <Text hyphenationCallback={splitLongWord} {...props} />;
}

function CvDocument({ model, s, photo }: { model: CvModel; s: PdfTheme; photo?: ExportPhoto }) {
  const title = model.name ? `CV - ${model.name}` : "CV";
  return (
    <Document title={title} author={model.name || undefined} language={model.lang} creator="Simón Jobs Lite" producer="Simón Jobs Lite">
      <Page size="LETTER" style={s.page}>
        {/*
          Every block hangs straight from the page and never splits: nested in one container, react-pdf
          misjudges the page end and prints over the footer. The line height goes on each block because,
          set on the page, it is applied twice to the footer, which then vanishes.
        */}
        <View style={s.body}>
          <Header model={model} s={s} photo={photo} />
        </View>
        {model.sections.flatMap((section) => sectionViews(section, s))}
        <View fixed style={s.footer}>
          <Text
            render={({ pageNumber, totalPages }) =>
              totalPages > 1 ? [model.name, `${pageNumber} / ${totalPages}`].filter(Boolean).join("  ·  ") : ""
            }
          />
        </View>
      </Page>
    </Document>
  );
}

function Header({ model, s, photo }: { model: CvModel; s: PdfTheme; photo?: ExportPhoto }) {
  return (
    <View style={[s.header, ...(photo ? [besidePhoto] : [])]}>
      {model.name ? <T style={s.name}>{model.name}</T> : null}
      {model.headline ? <T style={s.headline}>{model.headline}</T> : null}
      {model.contact.length ? (
        <View style={[shared.contact, s.contact]}>
          {model.contact.map((c, i) => (
            <T key={i} style={shared.contactItem}>
              {c.href ? <Link src={c.href} style={{ color: s.page.color, textDecoration: "none" }}>{c.text}</Link> : c.text}
              {i < model.contact.length - 1 ? CONTACT_SEPARATOR : ""}
            </T>
          ))}
        </View>
      ) : null}
      {/* eslint-disable-next-line jsx-a11y/alt-text -- a PDF image, not HTML */}
      {photo ? <Image src={photo.src} style={[s.photo, { borderRadius: photoCorner(photo.shape) }]} /> : null}
    </View>
  );
}

/** The heading travels with the first block, so it never ends a page alone. */
function sectionViews(section: Section, s: PdfTheme): ReactNode[] {
  return sectionBlocks(section, s).map((block, i) => (
    <View key={`${section.key}-${i}`} style={s.body} wrap={false}>
      {i === 0 && section.heading ? (
        <View style={s.heading}>
          <T style={s.headingText}>{section.heading}</T>
        </View>
      ) : null}
      {block}
    </View>
  ));
}

function sectionBlocks(section: Section, s: PdfTheme): ReactNode[] {
  switch (section.kind) {
    case "text":
      return section.paragraphs.map((p, i) => <T key={i} style={{ marginBottom: s.lineGap }}>{p}</T>);
    case "entries":
      return section.entries.flatMap((entry, i) => entryBlocks(entry, i, i === section.entries.length - 1, s));
    case "lines":
      return section.lines.map((l, i) => <LineView key={i} line={l} s={s} />);
    case "inline":
      return [<T key="inline" style={{ marginBottom: s.lineGap }}>{section.items.join("  ·  ")}</T>];
  }
}

function entryBlocks(entry: Entry, index: number, last: boolean, s: PdfTheme): ReactNode[] {
  const body = [
    ...entry.paragraphs.map((p, i) => <T key={`p${i}`} style={{ marginBottom: s.lineGap }}>{p}</T>),
    ...entry.bullets.map((b, i) => (
      <View key={`b${i}`} style={[shared.bullet, { marginBottom: s.lineGap }]}>
        <Text style={[shared.bulletMark, s.mark]}>•</Text>
        <T style={shared.bulletText}>{b}</T>
      </View>
    )),
  ];
  const head = (
    <View key="head">
      {entry.title || entry.dates ? (
        <DatedRow dates={entry.dates} length={entry.title.length} s={s} style={s.title}>
          {entry.title}
        </DatedRow>
      ) : null}
      {entry.subtitle || entry.place ? (
        <T style={{ marginBottom: s.lineGap }}>
          {entry.subtitle ? <Text style={s.subtitle}>{entry.subtitle}</Text> : null}
          {entry.place ? <Text style={s.place}>{entry.subtitle ? `, ${entry.place}` : entry.place}</Text> : null}
        </T>
      ) : null}
      {body[0]}
    </View>
  );
  const blocks = [head, ...body.slice(1)];
  return blocks.map((block, i) => (
    <View key={`${index}-${i}`} style={{ marginBottom: i === blocks.length - 1 && !last ? s.entryGap : 0 }}>{block}</View>
  ));
}

function LineView({ line, s }: { line: Line; s: PdfTheme }) {
  return (
    <View style={{ marginBottom: s.lineGap }}>
      <DatedRow dates={line.dates} length={line.label.length + line.text.length} s={s}>
        {line.label ? <Text style={s.strong}>{line.label}</Text> : null}
        {line.separator}
        {line.text}
      </DatedRow>
    </View>
  );
}

/**
 * Text on the left, dates on the right. When either would wrap, the dates go below instead:
 * two wrapped columns side by side come out mixed when a parser reads line by line.
 */
function DatedRow({ dates, length, s, style = {}, children }: {
  dates: string;
  length: number;
  s: PdfTheme;
  style?: Style;
  children: ReactNode;
}) {
  if (dates.length > 32 || length > 62) {
    return (
      <View>
        <T style={style}>{children}</T>
        {dates ? <T style={s.dates}>{dates}</T> : null}
      </View>
    );
  }
  return (
    <View style={shared.row}>
      <T style={[shared.rowMain, style]}>{children}</T>
      {dates ? <T style={[shared.dates, s.dates]}>{dates}</T> : null}
    </View>
  );
}
