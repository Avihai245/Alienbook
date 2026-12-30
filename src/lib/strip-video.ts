// Phone videos carry the place they were filmed. MP4 and MOV files are a list of boxes; the location sits in the
// "udta" and "meta" boxes of the movie header. Renaming those boxes to "free" makes every reader skip them, without
// moving a byte, so the picture and the sound are untouched. WebM recordings have no location field.
const four = (d: Uint8Array, o: number) => String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]);
const DROP = new Set(["udta", "meta", "uuid"]);

/** Size and type of the box at `o`, or null when it does not fit in `end`. */
function box(d: Uint8Array, o: number, end: number): { size: number; head: number; type: string } | null {
  if (o + 8 > end) return null;
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let size = v.getUint32(o), head = 8;
  if (size === 1) { if (o + 16 > end) return null; size = Number(v.getBigUint64(o + 8)); head = 16; }
  else if (size === 0) size = end - o;
  return size < head || o + size > end ? null : { size, head, type: four(d, o + 4) };
}

/** Blanks the metadata boxes inside a movie header, at the movie and the track level. Changes `d` in place. */
export function blankMoov(d: Uint8Array, start: number, end: number): number {
  let n = 0;
  for (let o = start; o < end;) {
    const b = box(d, o, end); if (!b) break;
    if (DROP.has(b.type)) { d.set([0x66, 0x72, 0x65, 0x65], o + 4); d.fill(0, o + b.head, o + b.size); n++; } // "free", and wipe what it held
    else if (b.type === "trak" || b.type === "mdia") n += blankMoov(d, o + b.head, o + b.size);
    o += b.size;
  }
  return n;
}

/** The same video without its location, device and free-text metadata. Throws when the file is not a readable MP4/MOV. */
export async function stripVideo(file: Blob): Promise<Blob> {
  const parts: BlobPart[] = []; let found = false;
  for (let o = 0; o < file.size;) {
    const h = new Uint8Array(await file.slice(o, o + 16).arrayBuffer());
    if (h.length < 8) break;
    const v = new DataView(h.buffer); let size = v.getUint32(0), head = 8; const type = four(h, 4);
    if (size === 1 && h.length >= 16) { size = Number(v.getBigUint64(8)); head = 16; } else if (size === 0) size = file.size - o;
    if (size < head || o + size > file.size) { if (found) { parts.push(file.slice(o)); break; } throw new Error("unreadable video"); }
    if (type === "moov") { const d = new Uint8Array(await file.slice(o, o + size).arrayBuffer()); blankMoov(d, head, d.length); parts.push(d); found = true; }
    else if (DROP.has(type)) { const d = new Uint8Array(size); d.set(h.slice(0, head)); d.set([0x66, 0x72, 0x65, 0x65], 4); parts.push(d); }
    else parts.push(file.slice(o, o + size));
    o += size;
  }
  if (!found) throw new Error("unreadable video");
  return new Blob(parts, { type: file.type });
}
