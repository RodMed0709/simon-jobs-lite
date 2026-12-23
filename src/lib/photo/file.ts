/** Reading and cutting the photo, all in the browser. Drawing it again leaves its metadata (place, camera, date) behind. */

import type { ExportPhoto } from "../export/photo";
import { PHOTO_CORNER } from "../export/styles";
import { placement, type Crop, type Size } from "./crop";

export type PhotoErrorCode = "heic" | "type" | "size" | "unreadable";
export class PhotoError extends Error {
  constructor(readonly code: PhotoErrorCode) {
    super(`Photo refused: ${code}`);
    this.name = "PhotoError";
  }
}

export type Photo = {
  /** The whole picture, to move it again later. */
  source: string;
  size: Size;
  crop: Crop;
  shape: ExportPhoto["shape"];
  /** The square that goes in the CV. */
  picture: string;
};

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_SOURCE = 2000;
const PICTURE = 600;
const SQUARE: Size = { width: PICTURE, height: PICTURE };

/** By its first bytes: the name and the type of a file can be anything. */
export function kindOf(bytes: Uint8Array): "jpeg" | "png" | "webp" | "heic" | null {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "webp";
  if (text(4, 8) === "ftyp" && /^(hei|hev|mif1|msf1)/.test(text(8, 12))) return "heic";
  return null;
}

type Place = { left: number; top: number; width: number; height: number };

function draw(image: CanvasImageSource, size: Size, prepare: (pen: CanvasRenderingContext2D) => void, place?: Place) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [size.width, size.height];
  const pen = canvas.getContext("2d");
  if (!pen) throw new PhotoError("unreadable");
  pen.imageSmoothingQuality = "high";
  prepare(pen);
  const { left, top, width, height } = place ?? { left: 0, top: 0, ...size };
  pen.drawImage(image, left, top, width, height);
  return canvas;
}

/** JPEG has no transparency: what was see-through becomes white, like the paper. */
const onWhite = (pen: CanvasRenderingContext2D) => {
  pen.fillStyle = "#ffffff";
  pen.fillRect(0, 0, pen.canvas.width, pen.canvas.height);
};

async function load(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new PhotoError("unreadable");
  }
  return image;
}

export async function readPhoto(file: File): Promise<Pick<Photo, "source" | "size">> {
  const kind = kindOf(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!kind) throw new PhotoError("type");
  if (kind === "heic") throw new PhotoError("heic");
  if (file.size > MAX_BYTES) throw new PhotoError("size");
  const url = URL.createObjectURL(file);
  try {
    // An <img> already turns the photo the way its EXIF orientation says.
    const image = await load(url);
    const scale = Math.min(1, MAX_SOURCE / Math.max(image.naturalWidth, image.naturalHeight));
    const size = { width: Math.max(1, Math.round(image.naturalWidth * scale)), height: Math.max(1, Math.round(image.naturalHeight * scale)) };
    return { source: draw(image, size, onWhite).toDataURL("image/jpeg", 0.9), size };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function cutPhoto({ source, size, crop }: Pick<Photo, "source" | "size" | "crop">): Promise<string> {
  const { left, top, width, height } = placement(crop, size);
  const place = { left: left * PICTURE, top: top * PICTURE, width: width * PICTURE, height: height * PICTURE };
  return draw(await load(source), SQUARE, onWhite, place).toDataURL("image/jpeg", 0.9);
}

/** The PDF rounds the picture by itself. Word cannot, so it gets one with see-through corners. */
export async function photoFor(ext: "pdf" | "docx", { picture, shape }: Photo): Promise<ExportPhoto> {
  if (ext === "pdf") return { src: picture, shape };
  const canvas = draw(await load(picture), SQUARE, (pen) => {
    pen.beginPath();
    // A hair inside the edge, where Word would leave the curve flat.
    pen.roundRect(2, 2, PICTURE - 4, PICTURE - 4, PICTURE * (shape === "circle" ? 0.5 : PHOTO_CORNER));
    pen.clip();
  });
  return { src: canvas.toDataURL("image/png"), shape };
}
