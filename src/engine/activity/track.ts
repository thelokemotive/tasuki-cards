// A run from a watch or phone file (GPX, TCX, FIT, or a zip of them): the track points, and the few numbers the
// app keeps from them. Pure, no DOM, no network: the file is read on the pupil's own phone and only the summary
// (date, minutes, km, metres climbed) is ever sent. The GPS points never leave the phone — a run that starts at
// home would otherwise show where the pupil lives.

export type ActivityFormat = 'gpx' | 'tcx' | 'fit';

export interface TrackPoint {
  /** Milliseconds since 1970 (UTC). */
  t?: number;
  lat?: number;
  lon?: number;
  /** Metres above sea level. */
  ele?: number;
  /** Cumulative distance the device recorded, metres (treadmill files have this and no position). */
  dist?: number;
  hr?: number;
}

/** What the device itself summed up (FIT session, TCX lap): preferred over our own sums when present. */
export interface DeviceTotals {
  startMs?: number;
  elapsedSec?: number;
  movingSec?: number;
  distanceM?: number;
  climbM?: number;
  descentM?: number;
}

export interface ParsedActivity {
  format: ActivityFormat;
  /** As the file names it: "running", "Running", "walking", "hiking", "cycling"… */
  sport?: string;
  name?: string;
  points: TrackPoint[];
  totals?: DeviceTotals;
}

export interface ActivitySummary {
  format: ActivityFormat;
  fileName?: string;
  sport?: string;
  /** Local start date (the phone's own time zone), YYYY-MM-DD. */
  date?: string;
  startMs?: number;
  elapsedSec: number;
  /** Time actually moving (pauses and stops left out). */
  movingSec: number;
  distanceKm: number;
  climbM: number;
  descentM: number;
  avgHr?: number;
  maxHr?: number;
  /** No GPS: a treadmill or indoor run (distance from the watch's own sensor). */
  indoor: boolean;
  points: number;
  /** Plain-English reasons to look twice (a car ride, a bike, a GPS jump). */
  flags: string[];
}

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance between two points, metres. */
export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * Metres climbed and descended from a noisy altitude trace. GPS altitude wobbles by several metres, so the trace
 * is smoothed (moving average over ~5 points) and a climb only counts once it has risen `threshold` metres above
 * the last low point (hysteresis). Barometric watches (Apple Watch, most Garmins) are much steadier; the same
 * threshold costs them little.
 */
export function climbOf(eles: number[], threshold = 3): { climbM: number; descentM: number } {
  const xs = eles.filter((e) => Number.isFinite(e));
  if (xs.length < 2) return { climbM: 0, descentM: 0 };
  const k = 2;
  const sm = xs.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let j = Math.max(0, i - k); j <= Math.min(xs.length - 1, i + k); j++) {
      s += xs[j];
      n++;
    }
    return s / n;
  });
  let climb = 0;
  let descent = 0;
  let ref = sm[0];
  for (const e of sm) {
    if (e - ref >= threshold) {
      climb += e - ref;
      ref = e;
    } else if (ref - e >= threshold) {
      descent += ref - e;
      ref = e;
    }
  }
  return { climbM: Math.round(climb), descentM: Math.round(descent) };
}

/** YYYY-MM-DD in the phone's own time zone (a 06:30 run in Japan is that day, not the day before in UTC). */
export function localDate(ms: number, tzOffsetMin = new Date(ms).getTimezoneOffset()): string {
  return new Date(ms - tzOffsetMin * 60000).toISOString().slice(0, 10);
}

const RUN_WORDS = /run|jog|trail|treadmill|walk|hik|^$/i;

/** The numbers kept from a parsed file. */
export function summarise(p: ParsedActivity, opts: { fileName?: string; tzOffsetMin?: number } = {}): ActivitySummary {
  const pts = p.points;
  const flags: string[] = [];
  const timed = pts.filter((x) => x.t != null);
  const startMs = p.totals?.startMs ?? timed[0]?.t;
  const endMs = timed.at(-1)?.t;
  let elapsedSec = p.totals?.elapsedSec ?? (startMs != null && endMs != null ? Math.max(0, (endMs - startMs) / 1000) : 0);

  // Distance and moving time from the points.
  const geo = pts.filter((x) => x.lat != null && x.lon != null);
  const indoor = geo.length < 2;
  let dist = 0;
  let moving = 0;
  let jumps = 0;
  if (!indoor) {
    for (let i = 1; i < geo.length; i++) {
      const a = geo[i - 1];
      const b = geo[i];
      const d = haversine(a as { lat: number; lon: number }, b as { lat: number; lon: number });
      const dt = a.t != null && b.t != null ? (b.t - a.t) / 1000 : undefined;
      if (dt != null && dt > 0 && d / dt > 12) {
        // Faster than 43 km/h between two points: a GPS jump (or a vehicle). Not counted.
        jumps++;
        continue;
      }
      dist += d;
      if (dt != null && dt > 0 && dt <= 30 && d / dt >= 0.5) moving += dt;
    }
  } else {
    const ds = pts.filter((x) => x.dist != null);
    if (ds.length >= 2) {
      dist = Math.max(0, ds.at(-1)!.dist! - ds[0].dist!);
      for (let i = 1; i < ds.length; i++) {
        const a = ds[i - 1];
        const b = ds[i];
        const dt = a.t != null && b.t != null ? (b.t - a.t) / 1000 : undefined;
        if (dt != null && dt > 0 && dt <= 30 && (b.dist! - a.dist!) / dt >= 0.5) moving += dt;
      }
    }
  }
  if (p.totals?.distanceM != null && p.totals.distanceM > 0) dist = p.totals.distanceM;
  let movingSec = p.totals?.movingSec ?? (moving > 0 ? moving : elapsedSec);
  if (!elapsedSec) elapsedSec = movingSec;
  if (movingSec > elapsedSec) movingSec = elapsedSec;

  const eleTrace = pts.map((x) => x.ele).filter((e): e is number => e != null);
  const own = climbOf(eleTrace);
  const climbM = p.totals?.climbM != null ? Math.round(p.totals.climbM) : own.climbM;
  const descentM = p.totals?.descentM != null ? Math.round(p.totals.descentM) : own.descentM;

  const hrs = pts.map((x) => x.hr).filter((h): h is number => h != null && h > 30 && h < 250);
  const distanceKm = Math.round(dist) / 1000;

  if (jumps > 3) flags.push(`${jumps} GPS jumps left out.`);
  const kmh = movingSec > 0 ? distanceKm / (movingSec / 3600) : 0;
  if (kmh > 22) flags.push(`Average ${kmh.toFixed(1)} km/h: faster than running. Was this a bike or a car?`);
  if (p.sport && !RUN_WORDS.test(p.sport)) flags.push(`The watch called this "${p.sport}", not a run.`);
  if (!pts.length && !p.totals) flags.push('No track points in the file.');
  if (distanceKm === 0) flags.push('No distance in the file.');

  return {
    format: p.format,
    ...(opts.fileName ? { fileName: opts.fileName } : {}),
    ...(p.sport ? { sport: p.sport } : {}),
    ...(startMs != null ? { startMs, date: localDate(startMs, opts.tzOffsetMin) } : {}),
    elapsedSec: Math.round(elapsedSec),
    movingSec: Math.round(movingSec),
    distanceKm,
    climbM,
    descentM,
    ...(hrs.length ? { avgHr: Math.round(hrs.reduce((s, h) => s + h, 0) / hrs.length), maxHr: Math.max(...hrs) } : {}),
    indoor,
    points: pts.length,
    flags,
  };
}
