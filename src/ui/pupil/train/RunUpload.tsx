// Upload a run from a watch or phone: a .gpx, .tcx or .fit file, or a zip (Garmin "Export Original", Strava,
// Apple Health "Export All Health Data"). The file is read on this phone; only the date, minutes, km and metres
// climbed are sent (never the GPS points: a run from home would show where the pupil lives).
import { useRef, useState } from 'react';
import { readActivityFile, runLogFrom, type ActivitySummary } from '../../../engine/activity';
import type { RandomAccess } from '../../../engine/activity/zip';
import { formatTime } from '../../../engine/format';
import { formatShortDate } from '../../../engine/dates';

export const fileSource = (f: Blob): RandomAccess => ({
  size: f.size,
  read: async (o, l) => new Uint8Array(await f.slice(o, o + l).arrayBuffer()),
});

export async function inflateRaw(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open zip files: unzip it first and pick the .gpx or .fit file.');
  const stream = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw' as CompressionFormat));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export interface PickedRun {
  summary: ActivitySummary;
  date: string;
  minutes: number;
  km: number;
  climbM: number;
  flags: string[];
}

function HowTo() {
  return (
    <details className="small ru-how">
      <summary>How do I get the file?</summary>
      <dl>
        <dt>Apple Watch</dt>
        <dd>
          <strong>With an app</strong> (Strava, HealthFit, WorkOutDoors, Runna): open the run → Share or Export → GPX or FIT → Save to Files, then pick it here. On the Strava website: the run → ⋯ → Export GPX.
        </dd>
        <dd>
          <strong>With no app:</strong> iPhone Health app → your picture (top right) → Export All Health Data → Save to Files. Pick <em>export.zip</em> here: only the routes of your last two weeks of runs are read, on this phone. Nothing else in your health data is opened or sent.
        </dd>
        <dt>Garmin, Coros, Suunto, Polar</dt>
        <dd>Garmin Connect: the run → ⚙ → Export Original (a zip with a .fit) or Export to GPX. Coros, Suunto and Polar apps: Share → .fit or .gpx.</dd>
        <dt>Android phone</dt>
        <dd>Strava or your running app → Export GPX.</dd>
      </dl>
      <p className="tiny muted">Treadmill runs on a watch have no route: use “Treadmill photo” instead. Only the date, time, distance and climb are sent to your coach, never the map of where you ran.</p>
    </details>
  );
}

export function RunUpload({ today, onPick }: { today: string; onPick: (r: PickedRun) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [runs, setRuns] = useState<ActivitySummary[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setNotes([]);
    try {
      const r = await readActivityFile(f.name, fileSource(f), { inflate: inflateRaw, today, days: 14 });
      setRuns(r.runs);
      setNotes([...r.errors, ...(r.skippedOld ? [`${r.skippedOld} older run${r.skippedOld === 1 ? '' : 's'} left out (only the last 14 days can be logged).`] : []), ...(!r.runs.length && !r.errors.length ? ['No runs from the last two weeks in this file.'] : [])]);
    } catch (e) {
      setRuns([]);
      setNotes([e instanceof Error ? e.message : String(e)]);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };

  return (
    <div className="ru">
      <input ref={ref} type="file" hidden accept=".gpx,.tcx,.fit,.zip,application/gpx+xml,application/zip,application/octet-stream" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Run file from a watch or phone" data-testid="run-file" />
      <button className="btn btn-primary" onClick={() => ref.current?.click()} disabled={busy}>
        {busy ? 'Reading…' : '⌚ Upload a run file (GPX, FIT, TCX, Apple Health)'}
      </button>
      <HowTo />
      {notes.map((n) => (
        <p key={n} className="small tw-caution">
          {n}
        </p>
      ))}
      {runs && runs.length > 0 && (
        <ul className="ru-list">
          {runs.map((s, i) => {
            const d = runLogFrom(s, today);
            const pace = s.distanceKm > 0 ? formatTime(Math.round(s.movingSec / s.distanceKm)) : '–';
            return (
              <li key={`${s.fileName}-${i}`} className="ru-run">
                <div>
                  <strong>{s.date ? formatShortDate(s.date) : 'No date'}</strong> · {s.distanceKm.toFixed(2)} km · {formatTime(s.movingSec)} · {pace}/km
                  {s.climbM > 0 && <> · ⛰ {s.climbM} m</>}
                  {s.avgHr && <span className="muted"> · ♥ {s.avgHr}</span>}
                  {s.sport && <span className="muted tiny"> · {s.sport}</span>}
                </div>
                {[...d.problems, ...d.flags].map((p) => (
                  <div key={p} className="tiny tw-caution">
                    {p}
                  </div>
                ))}
                <button className="btn btn-sm btn-accent" disabled={d.problems.length > 0} onClick={() => onPick({ summary: s, ...d })} data-testid="pick-run">
                  Log this run
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
