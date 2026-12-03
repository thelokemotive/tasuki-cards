// GPX in Quick Entry (Dec 2026): read a watch or phone recording in the browser and fill in distance, climb, date
// and time. The file itself is never uploaded or stored: only the summary numbers are saved with the result.
import { useRef, useState } from 'react';
import type { GpxSummary } from '../../types';
import type { Config } from '../../engine/config';
import { GPX_FLAG_TEXT, gpxTimeFor, readGpx } from '../../engine/gpx';
import { formatKm, formatTime } from '../../engine/format';

/** A button that reads a .gpx file. Calls onRead with the summary, or onError with a plain message. */
export function GpxFileButton({ config, onRead, onError }: { config: Config; onRead: (s: GpxSummary) => void; onError: (msg: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const read = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      if (f.size > 30 * 1024 * 1024) throw new Error('That file is over 30 MB: export a single activity as GPX.');
      onRead(readGpx(await f.text(), config.gpx));
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Could not read that file.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <>
      <input ref={input} type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" hidden onChange={(e) => read(e.target.files?.[0])} data-testid="gpx-file" />
      <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Reading…' : '📍 Load a GPX file'}
      </button>
    </>
  );
}

/** What the file says, the time that will be used, and anything to check. */
export function GpxSummaryView({ s, kind, onClear }: { s: GpxSummary; kind: string; onClear: () => void }) {
  const t = gpxTimeFor(s, kind);
  const c = s.climbing;
  return (
    <div className="panel" style={{ padding: 10, margin: 0 }} data-testid="gpx-summary">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <strong className="small">GPX{s.name ? `: ${s.name}` : ''}</strong>
        <button type="button" className="btn btn-sm" onClick={onClear}>
          Remove
        </button>
      </div>
      <p className="small" style={{ margin: '6px 0' }}>
        {formatKm(s.distanceKm)} · +{Math.round(s.climbM)} m / −{Math.round(s.descentM)} m
        {s.elapsedSec != null && <> · elapsed {formatTime(s.elapsedSec)}</>}
        {s.movingSec != null && s.movingSec !== s.elapsedSec && <> · moving {formatTime(s.movingSec)}</>}
        {s.date && <> · {s.date}</>}
      </p>
      {t.sec != null && (
        <p className="small muted" style={{ margin: '0 0 6px' }}>
          Time filled in: the {t.which} time ({kind === 'race' || kind === 'relay_leg' || kind === 'parkrun' ? 'races are timed start to finish' : 'stops are left out of a training run'}). Change it above if the official time differs.
        </p>
      )}
      {c && (
        <p className="small" style={{ margin: '0 0 6px' }}>
          {s.climbs.length} sustained climb{s.climbs.length === 1 ? '' : 's'}: {Math.round(c.gainM)} m up over {formatKm(c.horizKm)}
          {c.sec != null ? ` in ${formatTime(c.sec)}` : ''}. With enough timed climbing, CLB is scored on the climbs alone.
        </p>
      )}
      {s.flags.length > 0 && (
        <ul className="small" style={{ margin: 0, paddingLeft: 18, color: 'var(--warn)' }}>
          {s.flags.map((f) => (
            <li key={f}>{GPX_FLAG_TEXT[f] ?? f}</li>
          ))}
        </ul>
      )}
      <p className="tiny muted" style={{ margin: '6px 0 0' }}>
        Only these numbers are saved. The map, the track and any heart rate stay on this device.
      </p>
    </div>
  );
}
