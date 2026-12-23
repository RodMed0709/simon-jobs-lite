import type { Style } from "@react-pdf/types";
import { PHOTO_CORNER, PHOTO_SIZE, type CvAccent, type CvStyle } from "./styles";

const SERIF = "Source Serif 4";
const DISPLAY = "Source Serif 4 Display";
const SANS = "IBM Plex Sans";

export type FontFace = { fontFamily: string; fontWeight: number; fontStyle: "normal" | "italic"; file: string };
const face = (fontFamily: string, fontWeight: number, file: string, fontStyle: "normal" | "italic" = "normal"): FontFace =>
  ({ fontFamily, fontWeight, fontStyle, file });

const serif = [
  face(SERIF, 400, "SourceSerif4-Regular.ttf"),
  face(SERIF, 400, "SourceSerif4-It.ttf", "italic"),
  face(SERIF, 600, "SourceSerif4-Semibold.ttf"),
];
const display = [face(DISPLAY, 400, "SourceSerif4Display-Regular.ttf")];
const sans = [face(SANS, 400, "IBMPlexSans-Regular.ttf"), face(SANS, 600, "IBMPlexSans-SemiBold.ttf")];

export const allFaces = [...serif, ...display, ...sans];

/**
 * `body` sets font size and line height together: react-pdf works out one from the other.
 * `entryGap` goes between two jobs, `lineGap` under every line of text.
 */
export type PdfTheme = { faces: FontFace[]; entryGap: number; lineGap: number } & Record<
  | "page" | "body" | "header" | "name" | "headline" | "contact"
  | "heading" | "headingText" | "title" | "strong" | "subtitle" | "place" | "dates" | "mark" | "photo" | "footer",
  Style
>;

const ink = "#1b1b1b";
const black = "#000000";
const grey = "#5a5a5a";

function page(top: number, side: number, bottom = 54): Style {
  return { color: ink, paddingTop: top, paddingBottom: bottom, paddingHorizontal: side };
}
function footer(side: number, textAlign: "left" | "center" | "right"): Style {
  return { position: "absolute", bottom: 26, left: side, right: side, fontSize: 8, color: "#6b6b6b", textAlign };
}

export function pdfTheme(style: CvStyle, accent: CvAccent): PdfTheme {
  switch (style) {
    case "harvard":
      return {
        faces: serif, entryGap: 6, lineGap: 2.5,
        page: { ...page(48, 60), color: black, fontFamily: SERIF },
        body: { fontSize: 10.5, lineHeight: 1.34 },
        header: { marginBottom: 4 },
        name: { fontSize: 20, lineHeight: 1.15, fontWeight: 600, textAlign: "center" },
        headline: { fontSize: 11, marginTop: 3, textAlign: "center" },
        contact: { fontSize: 9.5, marginTop: 4, justifyContent: "center" },
        heading: { marginTop: 9, marginBottom: 5, paddingBottom: 1.5, borderBottomWidth: 0.8, borderBottomColor: black },
        headingText: { fontSize: 12, fontWeight: 600 },
        title: { fontWeight: 600 },
        strong: { fontWeight: 600 },
        subtitle: { fontStyle: "italic" },
        place: { fontStyle: "italic" },
        dates: {},
        mark: {},
        photo: {},
        footer: footer(60, "center"),
      };
    case "ats":
      return {
        faces: sans, entryGap: 7, lineGap: 2.5,
        page: { ...page(50, 58), color: black, fontFamily: SANS },
        body: { fontSize: 10, lineHeight: 1.42 },
        header: { marginBottom: 6 },
        name: { fontSize: 20, lineHeight: 1.15, fontWeight: 600 },
        headline: { fontSize: 11.5, marginTop: 4 },
        contact: { fontSize: 10, marginTop: 5 },
        heading: { marginTop: 12, marginBottom: 4 },
        headingText: { fontSize: 12.5, fontWeight: 600 },
        title: { fontWeight: 600 },
        strong: { fontWeight: 600 },
        subtitle: {},
        place: {},
        dates: {},
        mark: {},
        photo: {},
        footer: footer(58, "left"),
      };
    case "tech":
      return {
        faces: sans, entryGap: 4, lineGap: 1.2,
        page: { ...page(34, 40, 44), fontFamily: SANS },
        body: { fontSize: 9, lineHeight: 1.28 },
        header: { marginBottom: 2 },
        name: { fontSize: 18, lineHeight: 1.12, fontWeight: 600 },
        headline: { fontSize: 10, marginTop: 2 },
        contact: { fontSize: 8.75, marginTop: 3 },
        heading: { marginTop: 6, marginBottom: 3, paddingBottom: 1, borderBottomWidth: 0.6, borderBottomColor: "#8a8a8a" },
        headingText: { fontSize: 10, fontWeight: 600 },
        title: { fontWeight: 600 },
        strong: { fontWeight: 600 },
        subtitle: {},
        place: { color: grey },
        dates: { color: grey },
        mark: {},
        photo: {},
        footer: { ...footer(40, "right"), bottom: 20 },
      };
    case "executive":
      return {
        faces: [...display, ...serif, ...sans], entryGap: 10, lineGap: 3.5,
        page: { ...page(60, 68, 60), fontFamily: SANS },
        body: { fontSize: 10, lineHeight: 1.52 },
        header: { marginBottom: 8, paddingBottom: 14, borderBottomWidth: 1.2, borderBottomColor: accent },
        name: { fontFamily: DISPLAY, fontSize: 29, lineHeight: 1.12 },
        headline: { fontSize: 12, color: accent, marginTop: 5 },
        contact: { fontSize: 9.5, marginTop: 8 },
        heading: { marginTop: 14, marginBottom: 6 },
        headingText: { fontFamily: SERIF, fontWeight: 600, fontSize: 14, color: accent },
        title: { fontWeight: 600, fontSize: 10.5 },
        strong: { fontWeight: 600 },
        subtitle: {},
        place: { color: grey },
        dates: { fontSize: 9.5, color: grey, paddingTop: 0.5 },
        mark: {},
        photo: {},
        footer: footer(68, "left"),
      };
    case "photo":
      return {
        faces: sans, entryGap: 6, lineGap: 2.5,
        page: { ...page(46, 54), fontFamily: SANS },
        body: { fontSize: 9.75, lineHeight: 1.42 },
        header: { marginBottom: 8 },
        name: { fontSize: 23, lineHeight: 1.15, fontWeight: 600 },
        headline: { fontSize: 12, color: accent, marginTop: 4 },
        contact: { fontSize: 9.25, marginTop: 7 },
        heading: { marginTop: 10, marginBottom: 5, paddingBottom: 1.5, borderBottomWidth: 0.6, borderBottomColor: "#b9b9b9" },
        headingText: { fontSize: 12, fontWeight: 600, color: accent },
        title: { fontWeight: 600, fontSize: 10.25 },
        strong: { fontWeight: 600 },
        subtitle: {},
        place: { color: grey },
        dates: { fontSize: 9.25, color: grey, paddingTop: 0.6 },
        mark: {},
        // Out of the flow and beside the name, so the text reads as if it were not there.
        photo: { position: "absolute", top: 0, right: 0, width: PHOTO_SIZE, height: PHOTO_SIZE },
        footer: footer(54, "center"),
      };
  }
}

/** Room for the photo, only when there is one. */
export const besidePhoto: Style = { minHeight: PHOTO_SIZE, paddingRight: PHOTO_SIZE + 20 };

export const photoCorner = (shape: "circle" | "rounded") => PHOTO_SIZE * (shape === "circle" ? 0.5 : PHOTO_CORNER);
