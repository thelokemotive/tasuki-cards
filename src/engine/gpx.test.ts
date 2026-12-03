import { describe, expect, it } from 'vitest';
import { elevationPivots, GPX_FLAG_TEXT, gpxForPublic, gpxForStorage, gpxTimeFor, haversineM, parseGpx, readGpx, summariseGpx, type GpxPoint } from './gpx';

/** Metres per degree of latitude (for building straight tracks due north). */
const M_PER_DEG = 111_195;

/**
 * A straight track due north: one point every `stepM` metres for `km`, elevation from `ele(xKm)`, time from
 * `secPerKm(xKm, grade)`. Seeded noise of ±`noiseM` on the elevation, like a phone's GPS.
 */
function track(km: number, ele: (x: number) => number, secPerKm: (x: number, grade: number) => number, opts: { stepM?: number; noiseM?: number; start?: number } = {}): GpxPoint[] {
  const step = opts.stepM ?? 20;
  const n = Math.round((km * 1000) / step);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const pts: GpxPoint[] = [];
  let t = opts.start ?? Date.parse('2026-11-14T23:00:00Z'); // 08:00 on 15 Nov in Tokyo
  for (let i = 0; i <= n; i++) {
    const x = (i * step) / 1000;
    if (i > 0) {
      const grade = (ele(x) - ele(x - step / 1000)) / step;
      t += secPerKm(x, grade) * (step / 1000) * 1000;
    }
    pts.push({ lat: 40 + (i * step) / M_PER_DEG, lon: 141, ele: ele(x) + (opts.noiseM ?? 0) * rnd(), t });
  }
  return pts;
}

function toXml(pts: GpxPoint[], name = 'Morning run'): string {
  const body = pts
    .map((p) => `<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}"><ele>${p.ele?.toFixed(1)}</ele>${p.t != null ? `<time>${new Date(p.t).toISOString()}</time>` : ''}<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>151</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`)
    .join('\n');
  return `<?xml version="1.0"?><gpx version="1.1" creator="Watch" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${name}</name><trkseg>${body}</trkseg></trk></gpx>`;
}

describe('GPX reader', () => {
  it('measures great-circle distance', () => {
    expect(haversineM({ lat: 40, lon: 141 }, { lat: 40 + 1000 / M_PER_DEG, lon: 141 })).toBeCloseTo(1000, 0);
  });

  it('reads track points with namespaces, elevation and time, and keeps no heart rate', () => {
    const pts = track(1, () => 300, () => 300);
    const xml = toXml(pts).replace(/<trkpt/g, '<gpx:trkpt').replace(/<\/trkpt>/g, '</gpx:trkpt>');
    const parsed = parseGpx(xml);
    expect(parsed.kind).toBe('track');
    expect(parsed.points).toHaveLength(pts.length);
    expect(parsed.points[0].ele).toBe(300);
    const s = readGpx(xml);
    expect(JSON.stringify(s)).not.toMatch(/151|hr|lat|lon/);
    expect(s.name).toBe('Morning run');
  });

  it('refuses text that is not GPX', () => {
    expect(() => readGpx('<html></html>')).toThrow(/not a GPX/);
  });

  it('reads a route (no times) and says so', () => {
    const xml = `<gpx><rte><name>Hachimantai</name>${Array.from({ length: 30 }, (_, i) => `<rtept lat="${40 + (i * 100) / M_PER_DEG}" lon="141"><ele>${400 + i * 10}</ele></rtept>`).join('')}</rte></gpx>`;
    const s = readGpx(xml);
    expect(s.flags).toContain('route');
    expect(s.flags).toContain('no-time');
    expect(s.distanceKm).toBeCloseTo(2.9, 1);
    expect(s.climbM).toBeCloseTo(290, -1);
    expect(GPX_FLAG_TEXT.route).toMatch(/route/);
  });

  it('a flat 10 km in 50 min: distance, no climb from ±3 m GPS noise, elapsed = moving', () => {
    const s = summariseGpx({ points: track(10, () => 200, () => 300, { noiseM: 3 }) });
    expect(s.distanceKm).toBeCloseTo(10, 1);
    expect(s.climbM).toBeLessThan(15);
    expect(s.elapsedSec).toBeCloseTo(3000, -1);
    expect(s.movingSec).toBeCloseTo(3000, -1);
    expect(s.date).toBe('2026-11-15');
    expect(s.climbs).toHaveLength(0);
    expect(s.flags).toEqual([]);
  });

  it('a mountain run: 500 m up over 5 km and back down, noise ignored, the climb found and timed', () => {
    const ele = (x: number) => (x <= 5 ? 300 + 100 * x : 800 - 100 * (x - 5));
    const pace = (_x: number, g: number) => (g > 0 ? 600 : 330);
    const s = summariseGpx({ points: track(10, ele, pace, { noiseM: 2 }) });
    expect(s.climbM).toBeGreaterThan(480);
    expect(s.climbM).toBeLessThan(520);
    expect(s.descentM).toBeGreaterThan(480);
    expect(s.climbs).toHaveLength(1);
    const c = s.climbs[0];
    expect(c.gainM).toBeGreaterThan(480);
    expect(c.horizKm).toBeCloseTo(5, 0);
    expect(c.gradePct).toBeCloseTo(10, 0);
    expect(c.sec).toBeGreaterThan(2900);
    expect(c.sec).toBeLessThan(3100);
    expect(s.climbing?.gainM).toBe(c.gainM);
    expect(s.maxEleM).toBeGreaterThan(790);
  });

  it('joins two rises across a small dip, keeps them apart across a big one', () => {
    // Up 200 m, down 10 m, up 200 m: one climb.
    const small = (x: number) => (x < 2 ? 100 * x : x < 2.2 ? 200 - 50 * (x - 2) : 190 + 100 * (x - 2.2));
    const a = summariseGpx({ points: track(4, small, () => 400) });
    expect(a.climbs).toHaveLength(1);
    expect(a.climbs[0].gainM).toBeGreaterThan(360); // 200 + 180 m of rises
    // Up 200 m, down 100 m, up 200 m: two climbs.
    const big = (x: number) => (x < 2 ? 100 * x : x < 3 ? 200 - 100 * (x - 2) : 100 + 100 * (x - 3));
    const b = summariseGpx({ points: track(5, big, () => 400) });
    expect(b.climbs).toHaveLength(2);
  });

  it('ignores rolling ground below the climb size and grade', () => {
    // ±10 m waves every 500 m: real ups and downs, but no sustained climb.
    const s = summariseGpx({ points: track(5, (x) => 200 + 10 * Math.sin((x * 2 * Math.PI) / 0.5), () => 300) });
    expect(s.climbs).toHaveLength(0);
    expect(s.climbM).toBeGreaterThan(100);
  });

  it('moving time leaves out a stop but keeps a slow steep hike', () => {
    const pts = track(4, (x) => (x < 2 ? 200 : 200 + 250 * (x - 2)), (_x, g) => (g > 0.2 ? 1500 : 300));
    // A 5-minute stop at 1 km: same place, time moves on.
    const i = pts.findIndex((p) => p.lat >= 40 + 1000 / M_PER_DEG);
    const stopped = [...pts.slice(0, i + 1), ...Array.from({ length: 30 }, (_, k) => ({ ...pts[i], t: (pts[i].t as number) + (k + 1) * 10_000 })), ...pts.slice(i + 1).map((p) => ({ ...p, t: (p.t as number) + 300_000 }))];
    const s = summariseGpx({ points: stopped });
    expect((s.elapsedSec as number) - (s.movingSec as number)).toBeGreaterThan(280);
    expect((s.elapsedSec as number) - (s.movingSec as number)).toBeLessThan(320);
    // The 25% hike at 25 min/km is moving.
    expect(s.movingSec).toBeGreaterThan(2 * 300 + 2 * 1500 - 60);
  });

  it('flags a recording that moves faster than running', () => {
    const s = summariseGpx({ points: track(10, () => 200, (x) => (x > 5 && x < 8 ? 90 : 300)) });
    expect(s.flags).toContain('too-fast');
  });

  it('flags gaps and few points', () => {
    const pts = track(1, () => 100, () => 300, { stepM: 100 });
    const jump = [...pts, { ...pts[pts.length - 1], lat: pts[pts.length - 1].lat + 2000 / M_PER_DEG, t: (pts[pts.length - 1].t as number) + 60_000 }];
    const s = summariseGpx({ points: jump });
    expect(s.flags).toContain('gaps');
    expect(s.flags).toContain('few-points');
  });

  it('saves no track name; the public copy drops heights and the climb list too; races use elapsed time', () => {
    const s = summariseGpx({ points: track(10, (x) => (x <= 5 ? 300 + 100 * x : 800 - 100 * (x - 5)), (_x, g) => (g > 0 ? 600 : 330)), name: 'Morning Run in Morioka' });
    expect(s.name).toBe('Morning Run in Morioka');
    expect(gpxForStorage(s)).not.toHaveProperty('name');
    expect(gpxForStorage(s).climbing).toEqual(s.climbing);
    const pub = gpxForPublic(s);
    expect(pub).not.toHaveProperty('maxEleM');
    expect(pub.climbs).toEqual([]);
    expect(pub.climbing).toEqual(s.climbing);
    const stopped = { ...s, elapsedSec: 3600, movingSec: 3300 };
    expect(gpxTimeFor(stopped, 'race')).toEqual({ sec: 3600, which: 'elapsed' });
    expect(gpxTimeFor(stopped, 'long_run')).toEqual({ sec: 3300, which: 'moving' });
  });

  it('elevation turning points need the threshold to turn', () => {
    expect(elevationPivots([100, 103, 101, 104, 102], 5)).toEqual([]);
    const p = elevationPivots([100, 98, 106, 110, 104, 103, 109], 5);
    expect(p.map((x) => x.ele)).toEqual([98, 110, 103, 109]);
  });
});
