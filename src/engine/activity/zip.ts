// Reading run files out of a zip without loading the whole zip: Garmin's "Export Original" (a zip holding one
// .fit), Strava's bulk export, and Apple Health's "Export All Health Data" (export.zip, often hundreds of MB,
// with every outdoor workout's GPS route in apple_health_export/workout-routes/route_YYYY-MM-DD_….gpx). Only
// the central directory (at the end) and the few entries wanted are read, through a random-access reader, so a
// 1 GB export on a phone costs a few kilobytes of memory plus the routes themselves.

export interface RandomAccess {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

export type Inflate = (raw: Uint8Array) => Promise<Uint8Array>;

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)) + b[i + 3] * 0x1000000;
const u64 = (b: Uint8Array, i: number) => u32(b, i) + u32(b, i + 4) * 0x100000000;

export function isZip(head: Uint8Array): boolean {
  return head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
}

const utf8 = new TextDecoder();

/** The entries of a zip (from its central directory). */
export async function zipEntries(src: RandomAccess): Promise<ZipEntry[]> {
  const tailLen = Math.min(src.size, 65557);
  const tail = await src.read(src.size - tailLen, tailLen);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 0x05 && tail[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not a zip file (or it is damaged).');
  let count = u16(tail, eocd + 10);
  let cdSize = u32(tail, eocd + 12);
  let cdOffset = u32(tail, eocd + 16);
  if (cdOffset === 0xffffffff || cdSize === 0xffffffff || count === 0xffff) {
    // ZIP64: the locator sits just before the end record.
    const loc = eocd - 20;
    if (loc < 0 || u32(tail, loc) !== 0x07064b50) throw new Error('Zip64 file without its locator.');
    const recOffset = u64(tail, loc + 8);
    const rec = await src.read(recOffset, 56);
    if (u32(rec, 0) !== 0x06064b50) throw new Error('Zip64 end record not found.');
    count = u64(rec, 32);
    cdSize = u64(rec, 40);
    cdOffset = u64(rec, 48);
  }
  const cd = await src.read(cdOffset, cdSize);
  const out: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < count && p + 46 <= cd.length; n++) {
    if (u32(cd, p) !== 0x02014b50) break;
    const method = u16(cd, p + 10);
    let compressedSize = u32(cd, p + 20);
    let size = u32(cd, p + 24);
    const nameLen = u16(cd, p + 28);
    const extraLen = u16(cd, p + 30);
    const commentLen = u16(cd, p + 32);
    let localOffset = u32(cd, p + 42);
    const name = utf8.decode(cd.subarray(p + 46, p + 46 + nameLen));
    // ZIP64 extra field: the 64-bit values, in order, for each that was 0xFFFFFFFF.
    let e = p + 46 + nameLen;
    const eEnd = e + extraLen;
    while (e + 4 <= eEnd) {
      const id = u16(cd, e);
      const len = u16(cd, e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === 0xffffffff) (size = u64(cd, q)), (q += 8);
        if (compressedSize === 0xffffffff) (compressedSize = u64(cd, q)), (q += 8);
        if (localOffset === 0xffffffff) localOffset = u64(cd, q);
      }
      e += 4 + len;
    }
    out.push({ name, method, compressedSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** One entry's bytes. */
export async function zipRead(src: RandomAccess, entry: ZipEntry, inflate: Inflate): Promise<Uint8Array> {
  const head = await src.read(entry.localOffset, 30);
  if (u32(head, 0) !== 0x04034b50) throw new Error(`Zip entry ${entry.name} is damaged.`);
  const start = entry.localOffset + 30 + u16(head, 26) + u16(head, 28);
  const raw = await src.read(start, entry.compressedSize);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return inflate(raw);
  throw new Error(`Zip entry ${entry.name} uses a compression this app cannot read.`);
}

/** Run files inside a zip (not macOS resource forks). */
export function runFilesIn(entries: ZipEntry[]): ZipEntry[] {
  return entries.filter((e) => /\.(gpx|tcx|fit)$/i.test(e.name) && !/(^|\/)__MACOSX\//.test(e.name) && !/(^|\/)\._/.test(e.name) && e.size > 0);
}

/** Date in an Apple Health route name: route_2026-12-08_6.31pm.gpx → 2026-12-08. */
export function appleRouteDate(name: string): string | undefined {
  return /workout-routes\/route_(\d{4}-\d{2}-\d{2})_/.exec(name)?.[1];
}

/** A RandomAccess over bytes already in memory (tests, small files). */
export function bytesSource(b: Uint8Array): RandomAccess {
  return { size: b.length, read: async (o, l) => b.subarray(o, o + l) };
}
