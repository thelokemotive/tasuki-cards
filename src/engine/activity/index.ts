// Reading a run from whatever the pupil's watch or phone gives them: a .gpx, .tcx or .fit file, or a zip of
// them (Garmin "Export Original", Strava, Apple Health "Export All Health Data"). See track.ts for what is kept.
import { daysBetween } from '../dates';
import { isFit, parseFit } from './fit';
import { summarise, type ActivitySummary } from './track';
import { parseGpx, parseTcx } from './xml';
import { appleRouteDate, bytesSource, isZip, runFilesIn, zipEntries, zipRead, type Inflate, type RandomAccess } from './zip';

export type { ActivitySummary } from './track';

const utf8 = new TextDecoder();

/** One file's bytes → its summary. */
export function readActivityBytes(name: string, bytes: Uint8Array, opts: { tzOffsetMin?: number } = {}): ActivitySummary {
  if (isFit(bytes)) return summarise(parseFit(bytes), { fileName: name, ...opts });
  const text = utf8.decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
  if (/<TrainingCenterDatabase/i.test(text) || /\.tcx$/i.test(name)) return summarise(parseTcx(utf8.decode(bytes)), { fileName: name, ...opts });
  if (/<gpx/i.test(text) || /\.gpx$/i.test(name)) return summarise(parseGpx(utf8.decode(bytes)), { fileName: name, ...opts });
  throw new Error(`${name}: not a GPX, TCX or FIT file.`);
}

export interface ReadOptions {
  inflate: Inflate;
  /** Today, YYYY-MM-DD: Apple Health exports are filtered to the last `days` days by route name. */
  today: string;
  days?: number;
  tzOffsetMin?: number;
  /** At most this many runs read out of one zip (newest first). */
  max?: number;
}

/**
 * Read a file the pupil picked. A zip gives every run inside it (Apple Health: only the last `days` days).
 * Returns newest first; files that cannot be read are reported in `errors`, not thrown.
 */
export async function readActivityFile(name: string, src: RandomAccess, o: ReadOptions): Promise<{ runs: ActivitySummary[]; errors: string[]; skippedOld: number }> {
  const head = await src.read(0, Math.min(src.size, 16));
  const errors: string[] = [];
  if (!isZip(head)) {
    try {
      return { runs: [readActivityBytes(name, await src.read(0, src.size), o)], errors, skippedOld: 0 };
    } catch (e) {
      return { runs: [], errors: [e instanceof Error ? e.message : String(e)], skippedOld: 0 };
    }
  }
  const days = o.days ?? 14;
  const all = runFilesIn(await zipEntries(src));
  let skippedOld = 0;
  const wanted = all.filter((e) => {
    const d = appleRouteDate(e.name);
    if (!d) return true;
    const age = daysBetween(d, o.today);
    // A route is named by its local start date; allow a day either side for time zones.
    const keep = age >= -1 && age <= days + 1;
    if (!keep) skippedOld++;
    return keep;
  });
  // Newest first by name (Apple and Strava names sort by date); cap the work on a phone.
  wanted.sort((a, b) => (a.name < b.name ? 1 : -1));
  const runs: ActivitySummary[] = [];
  for (const e of wanted.slice(0, o.max ?? 30)) {
    try {
      runs.push(readActivityBytes(e.name.split('/').pop()!, await zipRead(src, e, o.inflate), o));
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }
  if (!all.length) errors.push('No GPX, TCX or FIT files in this zip.');
  runs.sort((a, b) => (b.startMs ?? 0) - (a.startMs ?? 0));
  return { runs, errors, skippedOld };
}

/** Bytes in memory as a source (small files). */
export const fromBytes = bytesSource;

export interface RunLogDraft {
  date: string;
  minutes: number;
  km: number;
  climbM: number;
  /** Blocks sending. */
  problems: string[];
  /** Sent along for the coach to look at. */
  flags: string[];
}

/** What a run file becomes in a training log, with the checks the app makes before it can be sent. */
export function runLogFrom(s: ActivitySummary, today: string, maxDaysOld = 14): RunLogDraft {
  const problems: string[] = [];
  const minutes = Math.max(1, Math.round(s.movingSec / 60));
  const km = Math.round(s.distanceKm * 100) / 100;
  if (!s.date) problems.push('The file has no date: log this run by hand instead.');
  else if (s.date > today) problems.push('The run is dated in the future.');
  else if (daysBetween(s.date, today) > maxDaysOld) problems.push(`This run is from ${s.date}: only the last ${maxDaysOld} days can be logged.`);
  if (!(km > 0)) problems.push('No distance in the file.');
  if (km > 60) problems.push('More than 60 km: check the file.');
  if (minutes > 240) problems.push('Longer than 4 hours: check the file.');
  const kmh = s.movingSec ? s.distanceKm / (s.movingSec / 3600) : 0;
  if (kmh > 22) problems.push(`Average ${kmh.toFixed(1)} km/h is faster than running: was this a bike or a car?`);
  return { date: s.date ?? today, minutes: Math.min(240, minutes), km: Math.min(60, km), climbM: Math.min(3000, Math.max(0, s.climbM)), problems, flags: s.flags.filter((f) => !/faster than running/.test(f)) };
}
