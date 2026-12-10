// GPX files (a watch or phone recording of a run, or a route): distance, climb, time and the climbs in it.
// Pure: a file's text in, a summary out. Only the summary is ever kept. The track itself (where the runner
// went, where they started), heart rate and any other extension data are read past and never stored: the
// safeguarding note promises no location tracking.
import type { GpxSummary, ISODate } from '../types';
import { todayTokyo } from './dates';

/** One point of the track: degrees, metres above sea level, milliseconds since 1970. */
export interface GpxPoint {
  lat: number;
  lon: number;
  ele?: number;
  t?: number;
  /** First point of a new track segment (the watch was paused, or a new <trkseg>). */
  segStart?: boolean;
}

/** How the reader smooths and splits a track. Defaults in GPX_DEFAULTS (also config.gpx). */
export interface GpxOptions {
  /** Elevation hysteresis (m): a rise or fall counts only once it passes this, so GPS noise is not counted as climb. */
  eleThresholdM: number;
  /** A climb is a rise of at least this much (m)… */
  minClimbGainM: number;
  /** …at an average grade of at least this (%). */
  minClimbGradePct: number;
  /** A dip of no more than this (m) between two rises joins them into one climb. */
  mergeDipM: number;
  /** Moving below this horizontal speed (m/s), and not climbing or descending, is a stop. */
  stopSpeedMs: number;
  /** Faster than this (km/h) for a minute or more: probably not on foot (a bike, a car, a ski lift). */
  maxFootSpeedKmh: number;
}

export const GPX_DEFAULTS: GpxOptions = {
  eleThresholdM: 5,
  minClimbGainM: 30,
  minClimbGradePct: 4,
  mergeDipM: 15,
  stopSpeedMs: 0.4,
  maxFootSpeedKmh: 25,
};

const EARTH_M = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres (haversine). */
export function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

function attr(tag: string, name: string): number | undefined {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag);
  if (!m) return undefined;
  const v = Number(m[1]);
  return Number.isFinite(v) ? v : undefined;
}

function child(body: string, name: string): string | undefined {
  const m = new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>([^<]*)</(?:[\\w-]+:)?${name}>`, 'i').exec(body);
  return m ? m[1].trim() : undefined;
}

/**
 * The points of a GPX file, in order: track points (every <trkseg> of every <trk>), or, for a file with no
 * track, route points. Namespace prefixes are allowed. Points with no valid position are skipped.
 * Throws when the text is not GPX at all.
 */
export function parseGpx(xml: string): { points: GpxPoint[]; name?: string; kind: 'track' | 'route' } {
  if (!/<(?:[\w-]+:)?gpx\b/i.test(xml)) throw new Error('This is not a GPX file (no <gpx> element).');
  const name = child(/<(?:[\w-]+:)?(?:trk|rte|metadata)\b[\s\S]*?<\/(?:[\w-]+:)?(?:trk|rte|metadata)>/i.exec(xml)?.[0] ?? '', 'name');
  const read = (pointTag: string, segTag?: string): GpxPoint[] => {
    const out: GpxPoint[] = [];
    const segs = segTag ? [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${segTag}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${segTag}>`, 'gi'))].map((m) => m[1]) : [xml];
    for (const seg of segs) {
      let first = true;
      const re = new RegExp(`<(?:[\\w-]+:)?${pointTag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:[\\w-]+:)?${pointTag}>)`, 'gi');
      for (const m of seg.matchAll(re)) {
        const lat = attr(m[1], 'lat');
        const lon = attr(m[1], 'lon');
        if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
        const body = m[2] ?? '';
        const eleText = child(body, 'ele');
        const ele = eleText != null && eleText !== '' && Number.isFinite(Number(eleText)) ? Number(eleText) : undefined;
        const timeText = child(body, 'time');
        const t = timeText ? Date.parse(timeText) : NaN;
        out.push({ lat, lon, ...(ele != null ? { ele } : {}), ...(Number.isFinite(t) ? { t } : {}), ...(first && out.length > 0 ? { segStart: true } : {}) });
        first = false;
      }
    }
    return out;
  };
  const track = read('trkpt', 'trkseg');
  if (track.length) return { points: track, name, kind: 'track' };
  return { points: read('rtept'), name, kind: 'route' };
}

/**
 * Running median of 5 (2 either side): removes single-point elevation spikes without moving real slopes.
 * The window narrows evenly at the ends (1, then 3 points), so a steady ramp keeps its first and last height.
 */
function median5(xs: number[]): number[] {
  return xs.map((_, i) => {
    const half = Math.min(2, i, xs.length - 1 - i);
    const w = xs.slice(i - half, i + half + 1).sort((a, b) => a - b);
    return w[half];
  });
}

/** A turning point of the smoothed profile: index into the points, and its elevation. */
interface Pivot {
  i: number;
  ele: number;
}

/**
 * Turning points of an elevation profile with hysteresis: the profile turns only once it has moved
 * `threshold` metres back from its last extreme. Gain = sum of the rises between them. This is the usual way
 * to keep GPS elevation noise (a few metres either way) out of the climb total.
 */
export function elevationPivots(ele: number[], threshold: number): Pivot[] {
  if (ele.length === 0) return [];
  const pivots: Pivot[] = [];
  // Until the profile first moves `threshold`, watch both the lowest and the highest point so far: the first
  // turning point is whichever came first.
  let lo: Pivot = { i: 0, ele: ele[0] };
  let hi: Pivot = { i: 0, ele: ele[0] };
  let dir: 0 | 1 | -1 = 0;
  let ext: Pivot = lo;
  for (let i = 1; i < ele.length; i++) {
    const e = ele[i];
    if (dir === 0) {
      if (e > hi.ele) hi = { i, ele: e };
      if (e < lo.ele) lo = { i, ele: e };
      if (hi.ele - lo.ele >= threshold) {
        if (hi.i > lo.i) {
          pivots.push(lo);
          dir = 1;
          ext = hi;
        } else {
          pivots.push(hi);
          dir = -1;
          ext = lo;
        }
      }
      continue;
    }
    if (dir === 1) {
      if (e > ext.ele) ext = { i, ele: e };
      else if (ext.ele - e >= threshold) {
        pivots.push(ext);
        dir = -1;
        ext = { i, ele: e };
      }
    } else if (e < ext.ele) ext = { i, ele: e };
    else if (e - ext.ele >= threshold) {
      pivots.push(ext);
      dir = 1;
      ext = { i, ele: e };
    }
  }
  if (dir !== 0) pivots.push(ext);
  return pivots;
}

/** Tokyo calendar date of a timestamp (ms). */
function tokyoDate(t: number): ISODate {
  return todayTokyo(new Date(t));
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const round3 = (x: number) => Math.round(x * 1000) / 1000;

/**
 * The summary of a track. Distance is horizontal (as race distances are measured), from points at least 3 m
 * apart (standing still makes GPS wander, and the wander would count as distance). Climb and descent come from
 * the median-smoothed elevation with hysteresis (opts.eleThresholdM). Elapsed time is first to last point;
 * moving time leaves out stretches slower than opts.stopSpeedMs that also gain or lose no height (a steep
 * hike is moving, standing at a drinks table is not). Climbs: each rise between turning points, joined across
 * dips of at most opts.mergeDipM, kept when it gains opts.minClimbGainM at opts.minClimbGradePct or steeper.
 */
export function summariseGpx(input: { points: GpxPoint[]; name?: string; kind?: 'track' | 'route' }, options: Partial<GpxOptions> = {}): GpxSummary {
  const o = { ...GPX_DEFAULTS, ...options };
  const flags: string[] = [];
  // Points at least 3 m from the last one kept (a new segment always keeps its first point).
  const pts: GpxPoint[] = [];
  for (const p of input.points) {
    const last = pts[pts.length - 1];
    if (!last || p.segStart || haversineM(last, p) >= 3) pts.push(p);
  }
  if (input.kind === 'route') flags.push('route');
  if (pts.length < 20) flags.push('few-points');

  // Cumulative horizontal distance. A jump of more than 500 m between two points is a gap in the recording.
  const cum: number[] = [0];
  let gaps = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = haversineM(pts[i - 1], pts[i]);
    if (d > 500) gaps++;
    cum.push(cum[i - 1] + d);
  }
  const distanceKm = (cum[cum.length - 1] ?? 0) / 1000;

  const hasEle = pts.length > 1 && pts.every((p) => p.ele != null);
  const timed = pts.filter((p) => p.t != null);
  const hasTime = timed.length >= 2 && timed.length >= pts.length * 0.9;
  if (!hasEle) flags.push('no-elevation');
  if (!hasTime) flags.push('no-time');

  const smooth = hasEle ? median5(pts.map((p) => p.ele as number)) : [];
  const pivots = hasEle ? elevationPivots(smooth, o.eleThresholdM) : [];
  let climbM = 0;
  let descentM = 0;
  for (let k = 1; k < pivots.length; k++) {
    const dz = pivots[k].ele - pivots[k - 1].ele;
    if (dz > 0) climbM += dz;
    else descentM -= dz;
  }

  // Time: elapsed, moving, and a check for vehicle speeds (more than a minute faster than maxFootSpeedKmh).
  let elapsedSec: number | undefined;
  let movingSec: number | undefined;
  if (hasTime) {
    const t0 = timed[0].t as number;
    const t1 = timed[timed.length - 1].t as number;
    elapsedSec = Math.max(0, (t1 - t0) / 1000);
    let moving = 0;
    let fastSec = 0;
    let backwards = false;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (a.t == null || b.t == null) continue;
      const dt = (b.t - a.t) / 1000;
      if (dt < 0) backwards = true;
      if (!(dt > 0)) continue;
      if (dt > 600) gaps++;
      const dh = cum[i] - cum[i - 1];
      const dz = hasEle ? Math.abs(smooth[i] - smooth[i - 1]) : 0;
      const v = dh / dt;
      // Climbing or descending at 150 m/h or more is moving, however slow along the ground.
      if (v >= o.stopSpeedMs || dz / dt >= 150 / 3600) moving += Math.min(dt, 600);
      if (v * 3.6 > o.maxFootSpeedKmh) fastSec += dt;
    }
    movingSec = moving;
    if (backwards) flags.push('time-out-of-order');
    if (fastSec >= 60) flags.push('too-fast');
  }
  if (gaps > 0) flags.push('gaps');

  // Climbs: rises between turning points, joined across small dips, then filtered by size and grade.
  type Up = { from: number; to: number; gain: number };
  const ups: Up[] = [];
  for (let k = 1; k < pivots.length; k++) {
    const lo = pivots[k - 1];
    const hi = pivots[k];
    if (hi.ele <= lo.ele) continue;
    const prev = ups[ups.length - 1];
    // The dip between the previous rise's top and this rise's start.
    if (prev && k >= 2 && pivots[k - 2].i === prev.to && pivots[k - 2].ele - lo.ele <= o.mergeDipM) {
      prev.gain += hi.ele - lo.ele;
      prev.to = hi.i;
    } else {
      ups.push({ from: lo.i, to: hi.i, gain: hi.ele - lo.ele });
    }
  }
  const climbs = ups
    .map((u) => {
      const horizKm = (cum[u.to] - cum[u.from]) / 1000;
      const a = pts[u.from].t;
      const b = pts[u.to].t;
      const sec = hasTime && a != null && b != null && b > a ? (b - a) / 1000 : undefined;
      return { startKm: round3(cum[u.from] / 1000), horizKm: round3(horizKm), gainM: Math.round(u.gain), ...(sec != null ? { sec: Math.round(sec) } : {}), gradePct: horizKm > 0 ? round1(u.gain / (horizKm * 10)) : 0 };
    })
    .filter((c) => c.gainM >= o.minClimbGainM && c.gradePct >= o.minClimbGradePct);

  const timedClimbs = climbs.filter((c) => c.sec != null);
  const climbing =
    climbs.length > 0
      ? {
          horizKm: round3(climbs.reduce((s, c) => s + c.horizKm, 0)),
          gainM: climbs.reduce((s, c) => s + c.gainM, 0),
          ...(hasTime && timedClimbs.length === climbs.length ? { sec: timedClimbs.reduce((s, c) => s + (c.sec as number), 0) } : {}),
        }
      : undefined;

  const eles = smooth;
  return {
    ...(input.name ? { name: input.name.slice(0, 80) } : {}),
    points: pts.length,
    distanceKm: round3(distanceKm),
    climbM: Math.round(climbM),
    descentM: Math.round(descentM),
    ...(eles.length ? { minEleM: Math.round(Math.min(...eles)), maxEleM: Math.round(Math.max(...eles)) } : {}),
    ...(elapsedSec != null ? { elapsedSec: Math.round(elapsedSec) } : {}),
    ...(movingSec != null ? { movingSec: Math.round(movingSec) } : {}),
    ...(hasTime ? { date: tokyoDate(timed[0].t as number) } : {}),
    climbs: climbs.slice(0, 40),
    ...(climbing ? { climbing } : {}),
    flags,
  };
}

/** Read a GPX file's text into a summary. Throws with a plain message when the file cannot be used. */
export function readGpx(xml: string, options: Partial<GpxOptions> = {}): GpxSummary {
  const parsed = parseGpx(xml);
  if (parsed.points.length < 2) throw new Error('The GPX file has fewer than two points with a position.');
  return summariseGpx(parsed, options);
}

/**
 * The summary as saved on a performance: without the track's name, which often names a town ("Morning Run in …"),
 * so nothing in the store points to where a pupil lives or trains.
 */
export function gpxForStorage(s: GpxSummary): GpxSummary {
  const { name: _name, ...rest } = s;
  return rest;
}

/** The summary in the public copy for pupils: only what the ratings need (no heights above sea level, no climb list). */
export function gpxForPublic(s: GpxSummary): GpxSummary {
  const { name: _name, minEleM: _min, maxEleM: _max, ...rest } = s;
  return { ...rest, climbs: [] };
}

/** The time to use for a kind of result: races are timed start to finish, training runs on the move. */
export function gpxTimeFor(s: GpxSummary, kind: string): { sec?: number; which: 'elapsed' | 'moving' } {
  const race = kind === 'race' || kind === 'relay_leg' || kind === 'parkrun';
  return race ? { sec: s.elapsedSec ?? s.movingSec, which: 'elapsed' } : { sec: s.movingSec ?? s.elapsedSec, which: 'moving' };
}

/** Plain words for the summary's flags, for the import screen. */
export const GPX_FLAG_TEXT: Record<string, string> = {
  route: 'A planned route, not a recording: it has no time of its own (type the time).',
  'few-points': 'Very few points: distance and climb may be rough.',
  'no-elevation': 'No elevation in the file: type the climb from the race or course details.',
  'no-time': 'No times in the file: type the finishing time.',
  'time-out-of-order': 'Some times go backwards: check the time.',
  'too-fast': 'More than a minute faster than running pace: a bike, car or lift may be in the recording.',
  gaps: 'The recording has gaps (signal lost or the watch paused): check distance and time.',
};
