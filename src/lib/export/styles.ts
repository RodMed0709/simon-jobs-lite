export type CvStyle = "harvard" | "ats" | "tech" | "executive" | "photo";
export const cvStyles: readonly CvStyle[] = ["harvard", "ats", "tech", "executive", "photo"];
export const DEFAULT_STYLE: CvStyle = "harvard";

/** Teal, wine, green, indigo. All pass 7:1 on white. */
export const cvAccents = ["#17566b", "#7a2e3a", "#2b5a3a", "#3b3f8c"] as const;
export type CvAccent = (typeof cvAccents)[number];

/** Anything that is not one of ours (an old saved value, say) becomes the first accent. */
export function safeAccent(color: string): CvAccent {
  return cvAccents.find((accent) => accent === color.toLowerCase()) ?? cvAccents[0];
}

/** The others are black by design: the accent does nothing there. */
export function usesAccent(style: CvStyle): boolean {
  return style === "executive" || style === "photo";
}

/** Side of the photo on paper, in points: about 3.2 cm. */
export const PHOTO_SIZE = 92;
/** Corner radius of a photo with rounded corners, as a part of its side. */
export const PHOTO_CORNER = 0.1;
