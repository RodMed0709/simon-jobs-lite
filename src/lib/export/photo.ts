/** The photo as the files need it. It is only used by the "photo" style. */
export type ExportPhoto = {
  /** The square picture as a data URL (JPEG). */
  src: string;
  shape: "circle" | "rounded";
};
