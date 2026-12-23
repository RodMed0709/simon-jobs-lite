import { ImportError } from "./errors";

export type ZipEntry = { name: string; method: number; encrypted: boolean; packed: number; size: number; offset: number };

/** Lists a ZIP without unpacking it, to know what is inside and how big it gets. */
export function listZip(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    let end = bytes.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new RangeError("no end of central directory");

    const entries: ZipEntry[] = [];
    let at = view.getUint32(end + 16, true);
    for (let left = view.getUint16(end + 10, true); left > 0; left--) {
      if (view.getUint32(at, true) !== 0x02014b50) throw new RangeError("bad central directory");
      const nameLength = view.getUint16(at + 28, true);
      entries.push({
        name: new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)),
        encrypted: (view.getUint16(at + 8, true) & 1) === 1,
        method: view.getUint16(at + 10, true),
        packed: view.getUint32(at + 20, true),
        size: view.getUint32(at + 24, true),
        offset: view.getUint32(at + 42, true),
      });
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return entries;
  } catch (cause) {
    throw new ImportError("corrupt", { cause });
  }
}

function packedData(bytes: Uint8Array, entry: ZipEntry): Uint8Array<ArrayBuffer> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  return bytes.slice(start, start + entry.packed);
}

const inflate = (data: Uint8Array<ArrayBuffer>) => new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));

export async function readZipText(bytes: Uint8Array, entry: ZipEntry): Promise<string> {
  const data = packedData(bytes, entry);
  return entry.method === 0 ? new TextDecoder().decode(data) : new Response(inflate(data)).text();
}

/** Unpacks without keeping anything, and stops at the limit: the size a ZIP declares can be a lie. */
export async function checkUnpackedSize(bytes: Uint8Array, entries: ZipEntry[], limit: number): Promise<void> {
  let total = 0;
  for (const entry of entries) {
    if (entry.method === 0) {
      total += entry.packed;
    } else {
      const reader = inflate(packedData(bytes, entry)).getReader();
      for (let part = await reader.read(); !part.done && total <= limit; part = await reader.read()) total += part.value.length;
      await reader.cancel().catch(() => {});
    }
    if (total > limit) throw new ImportError("too_large");
  }
}
