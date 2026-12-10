import { describe, expect, it } from 'vitest';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { climbOf, haversine, summarise } from './track';
import { parseGpx, parseTcx } from './xml';
import { parseFit } from './fit';
import { readActivityBytes, readActivityFile, runLogFrom, fromBytes } from './index';

const enc = new TextEncoder();
const inflate = async (b: Uint8Array) => new Uint8Array(inflateRawSync(b));

/** A straight run north from a made-up start, one point every 5 s at `mps`, climbing `climbPerPt` m a point. */
function gpx(n: number, opts: { mps?: number; climbPerPt?: number; start?: string; type?: string; hr?: boolean } = {}) {
  const mps = opts.mps ?? 3;
  const t0 = Date.parse(opts.start ?? '2026-12-08T06:30:00Z');
  const dLat = (mps * 5) / 111195;
  const pts = Array.from({ length: n }, (_, i) => {
    const t = new Date(t0 + i * 5000).toISOString();
    return `<trkpt lat="${(40.0 + i * dLat).toFixed(7)}" lon="140.9"><ele>${(500 + i * (opts.climbPerPt ?? 0)).toFixed(1)}</ele><time>${t}</time>${opts.hr ? `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${150 + (i % 10)}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>` : ''}</trkpt>`;
  });
  return `<?xml version="1.0"?><gpx version="1.1" creator="Test"><trk><name>Morning Run</name>${opts.type ? `<type>${opts.type}</type>` : ''}<trkseg>${pts.join('')}</trkseg></trk></gpx>`;
}

describe('track maths', () => {
  it('haversine: 1/60 degree of latitude is about 1853 m', () => {
    expect(haversine({ lat: 40, lon: 140 }, { lat: 40 + 1 / 60, lon: 140 })).toBeCloseTo(1853, -1);
  });
  it('climb ignores GPS wobble but counts real hills', () => {
    const wobble = Array.from({ length: 200 }, (_, i) => 500 + (i % 2 ? 1.5 : -1.5));
    expect(climbOf(wobble).climbM).toBe(0);
    const hill = [...Array.from({ length: 50 }, (_, i) => 500 + i * 2), ...Array.from({ length: 50 }, (_, i) => 598 - i * 2)];
    const c = climbOf(hill);
    expect(c.climbM).toBeGreaterThan(85);
    expect(c.climbM).toBeLessThan(100);
    expect(c.descentM).toBeGreaterThan(85);
  });
});

describe('GPX (Apple Watch route, Strava)', () => {
  it('reads distance, moving time, climb, date and heart rate', () => {
    const s = summarise(parseGpx(gpx(361, { climbPerPt: 0.5, hr: true, type: 'running' })), { tzOffsetMin: -540 });
    expect(s.distanceKm).toBeCloseTo(5.4, 1); // 360 × 15 m
    expect(s.movingSec).toBe(1800);
    expect(s.climbM).toBeGreaterThan(170);
    expect(s.climbM).toBeLessThan(181);
    expect(s.date).toBe('2026-12-08');
    expect(s.avgHr).toBeGreaterThan(150);
    expect(s.indoor).toBe(false);
    expect(s.flags).toEqual([]);
  });
  it('uses the phone’s time zone for the date (an early run in Japan is not the day before)', () => {
    const s = summarise(parseGpx(gpx(20, { start: '2026-12-07T22:00:00Z' })), { tzOffsetMin: -540 });
    expect(s.date).toBe('2026-12-08');
  });
  it('leaves out pauses from moving time', () => {
    const a = gpx(100);
    const b = gpx(100, { start: '2026-12-08T07:00:00Z' }).replace(/[\s\S]*<trkseg>|<\/trkseg>[\s\S]*/g, '');
    const joined = a.replace('</trkseg>', `${b}</trkseg>`);
    const s = summarise(parseGpx(joined));
    expect(s.elapsedSec).toBeGreaterThan(2000);
    expect(s.movingSec).toBeLessThanOrEqual(1000);
  });
  it('flags a car ride and a bike', () => {
    expect(summarise(parseGpx(gpx(200, { mps: 9 }))).flags.join()).toMatch(/bike or a car/);
    expect(summarise(parseGpx(gpx(50, { type: 'cycling' }))).flags.join()).toMatch(/cycling/);
  });
});

describe('TCX', () => {
  it('reads a treadmill run with no GPS from the device distance and lap totals', () => {
    const pts = Array.from({ length: 121 }, (_, i) => `<Trackpoint><Time>${new Date(Date.parse('2026-12-09T08:00:00Z') + i * 10000).toISOString()}</Time><DistanceMeters>${i * 25}</DistanceMeters><HeartRateBpm><Value>140</Value></HeartRateBpm></Trackpoint>`);
    const tcx = `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-12-09T08:00:00Z</Id><Lap StartTime="2026-12-09T08:00:00Z"><TotalTimeSeconds>1200</TotalTimeSeconds><DistanceMeters>3000</DistanceMeters><Track>${pts.join('')}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
    const s = summarise(parseTcx(tcx));
    expect(s.indoor).toBe(true);
    expect(s.distanceKm).toBe(3);
    expect(s.movingSec).toBe(1200);
    expect(s.sport).toBe('Running');
    expect(s.avgHr).toBe(140);
  });
});

/** Writes a little FIT file: a session message and `n` records (some with compressed timestamps). */
function fitFile(n: number, opts: { sport?: number; ascent?: number } = {}): Uint8Array {
  const out: number[] = [];
  const u8 = (v: number) => out.push(v & 0xff);
  const u16 = (v: number) => (u8(v), u8(v >> 8));
  const u32 = (v: number) => (u16(v & 0xffff), u16(Math.floor(v / 65536)));
  const ts0 = Math.floor((Date.parse('2026-12-08T06:30:00Z') - 631065600000) / 1000);
  // Definition, local 0 = record: timestamp, lat, long, enhanced altitude, distance, heart rate.
  u8(0x40), u8(0), u8(0), u16(20), u8(6);
  [[253, 4, 0x86], [0, 4, 0x85], [1, 4, 0x85], [78, 4, 0x86], [5, 4, 0x86], [3, 1, 0x02]].forEach(([a, b, c]) => (u8(a), u8(b), u8(c)));
  // Definition, local 1 = record without timestamp (for compressed-timestamp headers): distance only.
  u8(0x41), u8(0), u8(0), u16(20), u8(1), u8(5), u8(4), u8(0x86);
  const semi = (deg: number) => Math.round((deg * 2 ** 31) / 180);
  for (let i = 0; i < n; i++) {
    const ts = ts0 + i * 2;
    if (i % 4 === 3) {
      u8(0x80 | (1 << 5) | (ts & 0x1f));
      u32(i * 600);
      continue;
    }
    u8(0x00), u32(ts), u32(semi(40 + (i * 6) / 111195) >>> 0), u32(semi(140.9) >>> 0), u32((500 + i * 0.25 + 500) * 5), u32(i * 600), u8(155);
  }
  // Session: start time, elapsed, timer, distance, ascent, sport.
  u8(0x42), u8(0), u8(0), u16(18), u8(6);
  [[2, 4, 0x86], [7, 4, 0x86], [8, 4, 0x86], [9, 4, 0x86], [22, 2, 0x84], [5, 1, 0x00]].forEach(([a, b, c]) => (u8(a), u8(b), u8(c)));
  u8(0x02), u32(ts0), u32(n * 2 * 1000), u32(n * 2 * 1000 - 4000), u32(n * 6 * 100), u16(opts.ascent ?? 123), u8(opts.sport ?? 1);
  const data = Uint8Array.from(out);
  const head = [14, 0x20, 0, 0, ...[0, 0, 0, 0], 0x2e, 0x46, 0x49, 0x54, 0, 0];
  const file = new Uint8Array(14 + data.length + 2);
  file.set(head);
  new DataView(file.buffer).setUint32(4, data.length, true);
  file.set(data, 14);
  return file;
}

describe('FIT (Garmin, Coros, Apple Watch via HealthFit)', () => {
  it('prefers the watch’s own session totals (barometric climb, timer time)', () => {
    const p = parseFit(fitFile(400));
    expect(p.points.length).toBe(400);
    expect(p.sport).toBe('running');
    const s = summarise(p, { tzOffsetMin: -540 });
    expect(s.climbM).toBe(123);
    expect(s.distanceKm).toBeCloseTo(2.4, 2);
    expect(s.movingSec).toBe(796);
    expect(s.date).toBe('2026-12-08');
    expect(s.avgHr).toBe(155);
  });
  it('reconstructs compressed timestamps', () => {
    const p = parseFit(fitFile(40));
    const t = p.points.map((x) => x.t!);
    for (let i = 1; i < t.length; i++) expect(t[i] - t[i - 1]).toBe(2000);
  });
  it('names a ski day as a ski day', () => {
    const s = summarise(parseFit(fitFile(50, { sport: 13 })));
    expect(s.flags.join()).toMatch(/alpine skiing/);
  });
  it('rejects a file that is not FIT', () => {
    expect(() => parseFit(enc.encode('hello world, not a fit file'))).toThrow();
  });
});

/** A minimal zip (deflate) of the given files. */
function zip(files: Record<string, Uint8Array>): Uint8Array {
  const parts: Uint8Array[] = [];
  const cd: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const nm = enc.encode(name);
    const comp = new Uint8Array(deflateRawSync(data));
    const lh = new Uint8Array(30 + nm.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, 8, true);
    lv.setUint32(18, comp.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nm.length, true);
    lh.set(nm, 30);
    const ch = new Uint8Array(46 + nm.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nm.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nm, 46);
    parts.push(lh, comp);
    cd.push(ch);
    offset += lh.length + comp.length;
  }
  const cdSize = cd.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, cd.length, true);
  ev.setUint16(10, cd.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const all = [...parts, ...cd, end];
  const out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
  let p = 0;
  for (const c of all) out.set(c, p), (p += c.length);
  return out;
}

describe('zips', () => {
  it('Apple Health export: only recent workout routes are read', async () => {
    const z = zip({
      'apple_health_export/export.xml': enc.encode('<HealthData/>'),
      'apple_health_export/workout-routes/route_2026-12-08_6.31am.gpx': enc.encode(gpx(100)),
      'apple_health_export/workout-routes/route_2026-10-01_5.00pm.gpx': enc.encode(gpx(100, { start: '2026-10-01T08:00:00Z' })),
    });
    const r = await readActivityFile('export.zip', fromBytes(z), { inflate, today: '2026-12-10' });
    expect(r.runs.length).toBe(1);
    expect(r.skippedOld).toBe(1);
    expect(r.errors).toEqual([]);
  });
  it('Garmin "Export Original": a zip holding one FIT', async () => {
    const r = await readActivityFile('12345.zip', fromBytes(zip({ '12345_ACTIVITY.fit': fitFile(100) })), { inflate, today: '2026-12-10' });
    expect(r.runs[0].format).toBe('fit');
  });
  it('a single GPX file', async () => {
    const r = await readActivityFile('run.gpx', fromBytes(enc.encode(gpx(60))), { inflate, today: '2026-12-10' });
    expect(r.runs[0].distanceKm).toBeGreaterThan(0.8);
  });
  it('a file that is none of these', async () => {
    const r = await readActivityFile('notes.txt', fromBytes(enc.encode('shopping list')), { inflate, today: '2026-12-10' });
    expect(r.runs).toEqual([]);
    expect(r.errors[0]).toMatch(/not a GPX/);
  });
});

describe('a run file becomes a training log', () => {
  const s = readActivityBytes('run.gpx', enc.encode(gpx(361, { climbPerPt: 0.5 })), { tzOffsetMin: -540 });
  it('minutes, km and climb', () => {
    const d = runLogFrom(s, '2026-12-10');
    expect(d).toMatchObject({ date: '2026-12-08', minutes: 30, problems: [] });
    expect(d.km).toBeCloseTo(5.4, 1);
    expect(d.climbM).toBeGreaterThan(150);
  });
  it('refuses old runs and the future', () => {
    expect(runLogFrom(s, '2027-01-10').problems.join()).toMatch(/last 14 days/);
    expect(runLogFrom(s, '2026-12-01').problems.join()).toMatch(/future/);
  });
});
