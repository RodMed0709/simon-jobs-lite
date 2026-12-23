/** Which square of the picture is used. `x` and `y` are its centre, from 0 to 1; at zoom 1 it is as big as fits. */
export type Crop = { x: number; y: number; zoom: number };
export type Size = { width: number; height: number };

export const MAX_ZOOM = 4;
export const WHOLE: Crop = { x: 0.5, y: 0.5, zoom: 1 };

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Side of the square, in pixels of the picture. */
export function sideOf({ width, height }: Size, zoom: number): number {
  return Math.min(width, height) / zoom;
}

/** The square never leaves the picture. */
export function clampCrop(crop: Crop, size: Size): Crop {
  const zoom = between(crop.zoom, 1, MAX_ZOOM);
  const half = sideOf(size, zoom) / 2;
  const [x, y] = [half / size.width, half / size.height];
  return { x: between(crop.x, x, 1 - x), y: between(crop.y, y, 1 - y), zoom };
}

/** Moves the picture under the frame; the distances are parts of the side of the frame. */
export function pan(crop: Crop, size: Size, right: number, down: number): Crop {
  const side = sideOf(size, crop.zoom);
  return clampCrop({ ...crop, x: crop.x - (right * side) / size.width, y: crop.y - (down * side) / size.height }, size);
}

/** Zooms and keeps in place the point at `right`, `down` from the centre of the frame. */
export function zoomTo(crop: Crop, size: Size, zoom: number, right = 0, down = 0): Crop {
  const next = between(zoom, 1, MAX_ZOOM);
  const lost = sideOf(size, crop.zoom) - sideOf(size, next);
  return clampCrop({ x: crop.x + (right * lost) / size.width, y: crop.y + (down * lost) / size.height, zoom: next }, size);
}

/** Where the whole picture goes so that the frame shows the square, in parts of the side of the frame. */
export function placement(crop: Crop, size: Size) {
  const side = sideOf(size, crop.zoom);
  const [width, height] = [size.width / side, size.height / side];
  return { width, height, left: 0.5 - crop.x * width, top: 0.5 - crop.y * height };
}
