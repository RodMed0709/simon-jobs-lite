import type { Style } from "@react-pdf/types";
import { tint, type CvAccent, type CvStyle } from "./styles";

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
const sansLight = [face(SANS, 300, "IBMPlexSans-Light.ttf"), face(SANS, 500, "IBMPlexSans-Medium.ttf")];

export const allFaces = [...serif, ...display, ...sans, ...sansLight];

/** `body` sets font size and line height together: react-pdf works out one from the other. */
export type PdfTheme = { faces: FontFace[] } & Record<
  | "page" | "band" | "body" | "header" | "name" | "headline" | "contact"
  | "heading" | "headingText" | "block" | "title" | "strong" | "subtitle" | "place" | "dates" | "mark" | "footer",
  Style
>;

const ink = "#1b1b1b";
const grey = "#5a5a5a";

function page(top: number, side: number): Style {
  return { color: ink, paddingTop: top, paddingBottom: 54, paddingHorizontal: side };
}
function footer(side: number, textAlign: "left" | "center" | "right"): Style {
  return { position: "absolute", bottom: 28, left: side, right: side, fontSize: 8, color: "#6b6b6b", textAlign };
}

export function pdfTheme(style: CvStyle, accent: CvAccent): PdfTheme {
  switch (style) {
    case "classic":
      return {
        faces: serif,
        page: { ...page(50, 62), fontFamily: SERIF },
        band: { display: "none" },
        body: { fontSize: 10.5, lineHeight: 1.36 },
        header: { marginBottom: 6, alignItems: "center" },
        name: { fontSize: 25, lineHeight: 1.15, textAlign: "center" },
        headline: { fontSize: 12, fontStyle: "italic", color: "#444444", marginTop: 5, textAlign: "center" },
        contact: { justifyContent: "center", fontSize: 9.5, marginTop: 7 },
        heading: { marginTop: 9, marginBottom: 6, paddingBottom: 2, borderBottomWidth: 0.6, borderBottomColor: "#8a8a8a" },
        headingText: { fontSize: 12.5, fontWeight: 600 },
        block: {},
        title: { fontWeight: 600, fontSize: 11 },
        strong: { fontWeight: 600 },
        subtitle: { fontStyle: "italic" },
        place: { fontStyle: "italic" },
        dates: { fontSize: 10, paddingTop: 0.8 },
        mark: {},
        footer: footer(62, "center"),
      };
    case "modern":
      return {
        faces: sans,
        page: { ...page(48, 54), fontFamily: SANS },
        band: { position: "absolute", top: 0, left: 0, right: 0, height: 5, backgroundColor: accent },
        body: { fontSize: 9.75, lineHeight: 1.42 },
        header: { marginBottom: 8 },
        name: { fontSize: 25, lineHeight: 1.15, fontWeight: 600, letterSpacing: -0.3 },
        headline: { fontSize: 12, color: accent, marginTop: 5 },
        contact: { fontSize: 9, marginTop: 8 },
        heading: { marginTop: 11, marginBottom: 5 },
        headingText: { fontSize: 12, fontWeight: 600, color: accent },
        block: {},
        title: { fontWeight: 600, fontSize: 10.5 },
        strong: { fontWeight: 600 },
        subtitle: {},
        place: { color: grey },
        dates: { fontSize: 9, color: grey, paddingTop: 0.8 },
        mark: { color: accent },
        footer: footer(54, "right"),
      };
    case "minimal":
      return {
        faces: sansLight,
        page: { ...page(76, 88), fontFamily: SANS, fontWeight: 300 },
        band: { display: "none" },
        body: { fontSize: 9.5, lineHeight: 1.55 },
        header: { marginBottom: 14 },
        name: { fontSize: 19, lineHeight: 1.2, fontWeight: 300 },
        headline: { fontSize: 10.5, color: grey, marginTop: 3 },
        contact: { fontSize: 8.75, color: grey, marginTop: 10 },
        heading: { marginTop: 19, marginBottom: 6 },
        headingText: { fontSize: 9.5, fontWeight: 500, color: grey },
        block: {},
        title: { fontWeight: 500 },
        strong: { fontWeight: 500 },
        subtitle: {},
        place: {},
        dates: { color: grey },
        mark: { color: grey },
        footer: footer(88, "left"),
      };
    case "editorial":
      return {
        faces: [...display, ...serif, ...sans],
        page: { ...page(50, 52), fontFamily: SANS },
        band: { display: "none" },
        body: { fontSize: 9.5, lineHeight: 1.45 },
        header: { marginBottom: 8, paddingBottom: 14, borderBottomWidth: 1.4, borderBottomColor: ink },
        name: { fontFamily: DISPLAY, fontSize: 40, lineHeight: 1.05, letterSpacing: -0.6 },
        headline: { fontFamily: SERIF, fontStyle: "italic", fontSize: 14, color: accent, marginTop: 8 },
        contact: { fontSize: 9, marginTop: 10 },
        // The heading keeps a line to itself. Beside the text, a parser would join both in one line.
        heading: { marginTop: 7, marginBottom: 4 },
        headingText: { fontFamily: SERIF, fontSize: 13.5, color: accent },
        block: { marginLeft: 112 },
        title: { fontFamily: SERIF, fontWeight: 600, fontSize: 11.5 },
        strong: { fontWeight: 600 },
        subtitle: {},
        place: { color: grey },
        dates: { fontSize: 9, color: grey, paddingTop: 1 },
        mark: { color: accent },
        footer: { ...footer(52, "left"), left: 164 },
      };
    case "color":
      return {
        faces: sans,
        page: { ...page(46, 50), fontFamily: SANS },
        band: { display: "none" },
        body: { fontSize: 9.75, lineHeight: 1.42 },
        header: {
          backgroundColor: tint(accent, 0.13), marginTop: -46, marginHorizontal: -50, marginBottom: 10,
          paddingTop: 36, paddingBottom: 22, paddingHorizontal: 50,
        },
        name: { fontSize: 28, lineHeight: 1.12, fontWeight: 600, color: accent, letterSpacing: -0.3 },
        headline: { fontSize: 12, marginTop: 5 },
        contact: { fontSize: 9, marginTop: 10 },
        heading: { marginTop: 10, marginBottom: 6, borderLeftWidth: 3.5, borderLeftColor: accent, paddingLeft: 8 },
        headingText: { fontSize: 12.5, fontWeight: 600 },
        block: {},
        title: { fontWeight: 600, fontSize: 10.5 },
        strong: { fontWeight: 600 },
        subtitle: { color: accent },
        place: { color: grey },
        dates: { fontSize: 9, color: grey, paddingTop: 0.8 },
        mark: { color: accent },
        footer: footer(50, "center"),
      };
  }
}
