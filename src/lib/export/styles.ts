export type CvStyle = "classic" | "modern" | "minimal" | "editorial" | "color";
export const cvStyles: readonly CvStyle[] = ["classic", "modern", "minimal", "editorial", "color"];

/** Teal, wine, green, indigo. All pass 7:1 on white and 4.5:1 on the light tint behind the "color" header. */
export const cvAccents = ["#17566b", "#7a2e3a", "#2b5a3a", "#3b3f8c"] as const;
export type CvAccent = (typeof cvAccents)[number];

/** Anything that is not one of ours (an old saved value, say) becomes the first accent. */
export function safeAccent(color: string): CvAccent {
  return cvAccents.find((accent) => accent === color.toLowerCase()) ?? cvAccents[0];
}

/** "classic" and "minimal" are black and grey by design: the accent does nothing there. */
export function usesAccent(style: CvStyle): boolean {
  return style !== "classic" && style !== "minimal";
}

/** The accent mixed with white, for backgrounds. */
export function tint(accent: CvAccent, amount: number): string {
  const channel = (at: number) => {
    const value = parseInt(accent.slice(at, at + 2), 16);
    return Math.round(255 + (value - 255) * amount).toString(16).padStart(2, "0");
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}
