// FIT (Garmin, Coros, Suunto, Wahoo, and Apple Watch runs exported by apps such as HealthFit): a small decoder
// for the binary format that keeps only what a run summary needs — the record messages (time, position,
// altitude, distance, heart rate) and the session totals the watch computed itself (its barometric climb is
// better than anything we could work out from the points). Everything else in the file is skipped.
import type { DeviceTotals, ParsedActivity, TrackPoint } from './track';

/** FIT time is seconds since 1989-12-31T00:00:00Z. */
const FIT_EPOCH_MS = 631065600000;
const SEMI = 180 / 2 ** 31;

const SPORTS: Record<number, string> = {
  0: 'generic',
  1: 'running',
  2: 'cycling',
  4: 'fitness equipment',
  5: 'swimming',
  10: 'training',
  11: 'walking',
  12: 'cross-country skiing',
  13: 'alpine skiing',
  14: 'snowboarding',
  16: 'mountaineering',
  17: 'hiking',
};

interface FieldDef {
  num: number;
  size: number;
  base: number;
}
interface Def {
  global: number;
  little: boolean;
  fields: FieldDef[];
  devBytes: number;
}

function invalid(base: number, v: number): boolean {
  switch (base & 0x1f) {
    case 0x00: // enum
    case 0x02: // uint8
      return v === 0xff;
    case 0x01:
      return v === 0x7f;
    case 0x03:
      return v === 0x7fff;
    case 0x04:
      return v === 0xffff;
    case 0x05:
      return v === 0x7fffffff;
    case 0x06:
      return v === 0xffffffff;
    case 0x0a:
    case 0x0b:
    case 0x0c:
      return v === 0;
    default:
      return false;
  }
}

function readValue(dv: DataView, at: number, f: FieldDef, little: boolean): number | undefined {
  const t = f.base & 0x1f;
  let v: number;
  switch (t) {
    case 0x00:
    case 0x02:
    case 0x0a:
    case 0x0d:
      v = dv.getUint8(at);
      break;
    case 0x01:
      v = dv.getInt8(at);
      break;
    case 0x03:
      if (f.size < 2) return undefined;
      v = dv.getInt16(at, little);
      break;
    case 0x04:
    case 0x0b:
      if (f.size < 2) return undefined;
      v = dv.getUint16(at, little);
      break;
    case 0x05:
      if (f.size < 4) return undefined;
      v = dv.getInt32(at, little);
      break;
    case 0x06:
    case 0x0c:
      if (f.size < 4) return undefined;
      v = dv.getUint32(at, little);
      break;
    case 0x08:
      if (f.size < 4) return undefined;
      v = dv.getFloat32(at, little);
      return Number.isFinite(v) ? v : undefined;
    case 0x09:
      if (f.size < 8) return undefined;
      v = dv.getFloat64(at, little);
      return Number.isFinite(v) ? v : undefined;
    default:
      return undefined;
  }
  return invalid(f.base, v) ? undefined : v;
}

export function isFit(bytes: Uint8Array): boolean {
  return bytes.length >= 12 && bytes[8] === 0x2e && bytes[9] === 0x46 && bytes[10] === 0x49 && bytes[11] === 0x54; // ".FIT"
}

export function parseFit(bytes: Uint8Array): ParsedActivity {
  if (!isFit(bytes)) throw new Error('Not a FIT file.');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const points: TrackPoint[] = [];
  const totals: DeviceTotals = {};
  let sport: string | undefined;
  let subTreadmill = false;
  let sessions = 0;
  let file = 0;
  let lastTs = 0;
  // Chained FIT files (several activities in one) are read one after the other.
  while (file + 12 <= bytes.length && isFit(bytes.subarray(file))) {
    const headerSize = bytes[file];
    const dataSize = dv.getUint32(file + 4, true);
    let p = file + headerSize;
    const end = Math.min(bytes.length, p + dataSize);
    const defs = new Map<number, Def>();
    while (p < end) {
      const h = bytes[p++];
      if (h & 0x80) {
        // Compressed timestamp header: a data message with a 5-bit time offset.
        const local = (h >> 5) & 0x03;
        const offset = h & 0x1f;
        let ts = (lastTs & ~0x1f) + offset;
        if (offset < (lastTs & 0x1f)) ts += 0x20;
        lastTs = ts;
        const def = defs.get(local);
        if (!def) throw new Error('FIT file is damaged (data before its definition).');
        p = readMessage(def, p, ts);
        continue;
      }
      const local = h & 0x0f;
      if (h & 0x40) {
        // Definition message.
        const little = bytes[p + 1] === 0;
        const global = little ? dv.getUint16(p + 2, true) : dv.getUint16(p + 2, false);
        const n = bytes[p + 4];
        p += 5;
        const fields: FieldDef[] = [];
        for (let i = 0; i < n; i++) {
          fields.push({ num: bytes[p], size: bytes[p + 1], base: bytes[p + 2] });
          p += 3;
        }
        let devBytes = 0;
        if (h & 0x20) {
          const nd = bytes[p++];
          for (let i = 0; i < nd; i++) {
            devBytes += bytes[p + 1];
            p += 3;
          }
        }
        defs.set(local, { global, little, fields, devBytes });
        continue;
      }
      const def = defs.get(local);
      if (!def) throw new Error('FIT file is damaged (data before its definition).');
      p = readMessage(def, p);
    }
    file = end + 2; // skip the CRC
  }

  function readMessage(def: Def, p: number, compressedTs?: number): number {
    const vals = new Map<number, number>();
    let at = p;
    for (const f of def.fields) {
      if (at + f.size > bytes.length) throw new Error('FIT file is cut short.');
      const v = readValue(dv, at, f, def.little);
      if (v != null) vals.set(f.num, v);
      at += f.size;
    }
    at += def.devBytes;
    if (vals.has(253)) lastTs = vals.get(253)!;
    const ts = vals.get(253) ?? compressedTs;
    if (def.global === 20) {
      const alt = vals.get(78) ?? vals.get(2);
      const lat = vals.get(0);
      const lon = vals.get(1);
      points.push({
        ...(ts != null ? { t: FIT_EPOCH_MS + ts * 1000 } : {}),
        ...(lat != null && lon != null ? { lat: lat * SEMI, lon: lon * SEMI } : {}),
        ...(alt != null ? { ele: alt / 5 - 500 } : {}),
        ...(vals.has(5) ? { dist: vals.get(5)! / 100 } : {}),
        ...(vals.has(3) ? { hr: vals.get(3)! } : {}),
      });
    } else if (def.global === 18) {
      sessions++;
      const start = vals.get(2);
      if (start != null && totals.startMs == null) totals.startMs = FIT_EPOCH_MS + start * 1000;
      const add = (k: keyof DeviceTotals, v: number | undefined) => {
        if (v != null) totals[k] = (totals[k] ?? 0) + v;
      };
      add('elapsedSec', vals.has(7) ? vals.get(7)! / 1000 : undefined);
      add('movingSec', vals.has(8) ? vals.get(8)! / 1000 : undefined);
      add('distanceM', vals.has(9) ? vals.get(9)! / 100 : undefined);
      add('climbM', vals.get(22));
      add('descentM', vals.get(23));
      if (vals.has(5)) sport ??= SPORTS[vals.get(5)!] ?? `sport ${vals.get(5)}`;
      if (vals.get(6) === 1) subTreadmill = true;
    } else if (def.global === 12 && vals.has(0)) {
      sport ??= SPORTS[vals.get(0)!];
    }
    return at;
  }
  if (subTreadmill && sport === 'running') sport = 'treadmill running';
  return { format: 'fit', points, ...(sport ? { sport } : {}), ...(sessions ? { totals } : {}) };
}
