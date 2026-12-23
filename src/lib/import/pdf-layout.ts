/** The part of a PDF.js text item that the layout needs. */
export type PdfTextItem = { str: string; transform: number[]; width: number; height: number };

/** A run of text on one baseline. `y` grows upwards, as in the PDF. */
type Segment = { text: string; x0: number; x1: number; y: number; size: number };

const MIN_COLUMN_LINES = 4;
/** A page of a CV has a few hundred runs. Past this, looking for columns would freeze the tab. */
const MAX_COLUMN_SEGMENTS = 800;

/** Rebuilds the lines of a page, reading a two-column page one column at a time. */
export function layoutPage(items: PdfTextItem[]): string {
  const upright: Segment[] = [];
  const rotated: string[] = [];
  for (const item of items) {
    if (!item.str) continue;
    const [a, b, , , x, y] = item.transform;
    if (Math.abs(b) > Math.abs(a) * 0.2) {
      if (item.str.trim()) rotated.push(item.str);
      continue;
    }
    const size = item.height || Math.abs(a) || 10;
    addToSegments(upright, { text: item.str, x0: x, x1: x + item.width, y, size });
  }
  const segments = upright.filter((s) => s.text.trim());
  return [...readingOrder(segments), ...rotated].join("\n");
}

function addToSegments(segments: Segment[], next: Segment): void {
  const last = segments.at(-1);
  if (last && Math.abs(last.y - next.y) < last.size * 0.5) {
    const gap = next.x0 - last.x1;
    const blank = !next.text.trim();
    // A blank item as wide as a gutter separates; it does not join.
    if (gap > -last.size * 0.5 && gap < last.size * 1.2 && !(blank && next.x1 - next.x0 > last.size * 1.2)) {
      const spaced = /\s$/.test(last.text) || /^\s/.test(next.text);
      last.text += (gap > last.size * 0.2 && !spaced ? " " : "") + next.text;
      if (!blank) last.x1 = Math.max(last.x1, next.x1);
      return;
    }
  }
  if (next.text.trim()) segments.push({ ...next });
}

function readingOrder(segments: Segment[]): string[] {
  const gutter = findGutter(segments);
  if (gutter === null) return toLines(segments);

  const out: string[] = [];
  let left: Segment[] = [];
  let right: Segment[] = [];
  const flush = () => {
    out.push(...toLines(left), ...toLines(right));
    left = [];
    right = [];
  };
  for (const s of [...segments].sort((a, b) => b.y - a.y)) {
    if (s.x1 <= gutter + 1) left.push(s);
    else if (s.x0 >= gutter - 1) right.push(s);
    else {
      // Text across both columns closes what came above it.
      flush();
      out.push(s.text.trim());
    }
  }
  flush();
  return out;
}

/** The x where the right column starts, or null when the page reads as one column. */
function findGutter(segments: Segment[]): number | null {
  if (segments.length < MIN_COLUMN_LINES * 2 || segments.length > MAX_COLUMN_SEGMENTS) return null;
  const minX = Math.min(...segments.map((s) => s.x0));
  const maxX = Math.max(...segments.map((s) => s.x1));
  const width = maxX - minX;

  let best: { x: number; crossing: number; balance: number } | null = null;
  for (const x of new Set(segments.map((s) => Math.round(s.x0)))) {
    if (x < minX + width * 0.2 || x > minX + width * 0.8) continue;
    const left = segments.filter((s) => s.x1 <= x + 1);
    const right = segments.filter((s) => s.x0 >= x - 1);
    if (left.length < MIN_COLUMN_LINES || right.length < MIN_COLUMN_LINES) continue;
    const crossing = segments.length - left.length - right.length;
    if (crossing > segments.length * 0.25 || isRowLabel(left, right)) continue;
    const balance = Math.min(left.length, right.length);
    if (!best || crossing < best.crossing || (crossing === best.crossing && balance > best.balance)) {
      best = { x, crossing, balance };
    }
  }
  return best?.x ?? null;
}

/** Dates set to one side share their baseline with the text they belong to: that is a row, not a column. In a sidebar the lines only come close by chance. */
function isRowLabel(left: Segment[], right: Segment[]): boolean {
  const [small, big] = left.length < right.length ? [left, right] : [right, left];
  const aligned = small.filter((s) => big.some((o) => Math.abs(o.y - s.y) < s.size * 0.2)).length;
  const meanLength = small.reduce((sum, s) => sum + s.text.trim().length, 0) / small.length;
  return aligned / small.length > 0.7 && meanLength < 32;
}

function toLines(segments: Segment[]): string[] {
  const rows: Segment[][] = [];
  for (const s of [...segments].sort((a, b) => b.y - a.y)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - s.y) < Math.max(row[0].size, s.size) * 0.4) row.push(s);
    else rows.push([s]);
  }
  return rows.flatMap((row, i) => {
    const text = row
      .sort((a, b) => a.x0 - b.x0)
      .map((s) => s.text.trim())
      .join("  ");
    const above = rows[i - 1]?.[0];
    const newBlock = above && above.y - row[0].y > Math.max(above.size, row[0].size) * 1.9;
    return newBlock ? ["", text] : [text];
  });
}
