// Settings: calibrate the school treadmills' calories, once. A flat run on Quick Start (nobody types a weight in)
// gives the console's constant; an optional incline run checks its climb term. From then on a pupil's calories,
// distance and time give the whole climb of a hill session, which the console never shows. See kcal.ts.
import { useState } from 'react';
import { cloneConfig, nextConfigVersion } from '../../../engine/config';
import { parseTime } from '../../../engine/time';
import { calibrate, climbFromKcal, DEFAULT_KCAL_MODEL } from '../../../engine/treadmill/kcal';
import { Field, Panel } from '../../components/common';
import { useToast } from '../../components/Toast';
import { useData } from '../../data/DataContext';

const n = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

export function TreadmillCalibration() {
  const { config, today, commit } = useData();
  const toast = useToast();
  const model = config.treadmill.kcal ?? DEFAULT_KCAL_MODEL;
  const [flat, setFlat] = useState({ km: '1.000', time: '', kcal: '', gait: 'run' as 'walk' | 'run' });
  const [hill, setHill] = useState({ km: '', time: '', kcal: '', incline: '', gait: 'walk' as 'walk' | 'run' });
  const ft = flat.time.trim() ? parseTime(flat.time, { context: 'time', config }) : null;
  const ht = hill.time.trim() ? parseTime(hill.time, { context: 'time', config }) : null;
  const flatOk = ft?.ok && n(flat.km) > 0 && n(flat.kcal) > 0;
  const hillOk = ht?.ok && n(hill.km) > 0 && n(hill.kcal) > 0 && n(hill.incline) > 0;
  const result = flatOk
    ? calibrate(
        { kcal: n(flat.kcal), distanceKm: n(flat.km), timeSec: ft!.ok ? ft!.sec : 0, gait: flat.gait },
        hillOk ? { kcal: n(hill.kcal), distanceKm: n(hill.km), timeSec: ht!.ok ? ht!.sec : 0, inclinePct: n(hill.incline), gait: hill.gait } : undefined,
      )
    : null;
  const sane = result && result.kg >= 30 && result.kg <= 120;
  // A worked example with the current constant, so the coach sees what a pupil will see.
  const example = climbFromKcal({ kcal: 300, distanceKm: 3, timeSec: 30 * 60, gait: 'walk', model, maxInclinePct: config.treadmill.maxInclinePct });

  const save = async (kcal: typeof config.treadmill.kcal, note: string) => {
    const draft = cloneConfig(config);
    draft.treadmill = { ...draft.treadmill, kcal };
    const next = nextConfigVersion(config, draft, new Date().toISOString(), note);
    await commit({ put: { configs: [next] } });
    toast(`Config version ${next.version} applied: ${note}`, 'ok');
  };

  return (
    <Panel title="Treadmill: climb from calories">
      <p className="small muted">
        The console shows calories, distance and time but not the hill a pupil actually climbed (its incline readout is only the setting at that moment). The calories were worked out from every minute of incline, so the app works the climb back out of them. Now using:{' '}
        <strong>
          {model.kg} kg constant{model.climbFactor !== 1 ? `, climb × ${model.climbFactor}` : ''}
        </strong>{' '}
        ({config.treadmill.kcal?.calibratedOn ? `calibrated ${config.treadmill.kcal.calibratedOn}` : 'the usual Quick Start default, not yet calibrated'}). Example: 3 km walked in 30:00 showing 300 kcal ≈ {example.climbM} m up, averaging {example.gradePct}%.
      </p>
      <p className="small">
        <strong>To calibrate (10 minutes, once per model of treadmill):</strong> press Quick Start, do not type a weight. Run 1 km at a steady speed at 0% and write down the calories. Optionally, walk 1 km at a fixed incline (say 8%) and note those too.
      </p>
      <div className="grid-2">
        <div>
          <span className="label">Flat test (0%)</span>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <Field label="km"><input className="input" style={{ width: 80 }} inputMode="decimal" value={flat.km} onChange={(e) => setFlat({ ...flat, km: e.target.value })} /></Field>
            <Field label="Time"><input className="input" style={{ width: 90 }} placeholder="5:30" value={flat.time} onChange={(e) => setFlat({ ...flat, time: e.target.value })} /></Field>
            <Field label="kcal"><input className="input" style={{ width: 80 }} inputMode="numeric" value={flat.kcal} onChange={(e) => setFlat({ ...flat, kcal: e.target.value })} data-testid="cal-flat-kcal" /></Field>
            <Field label="Gait">
              <select className="input" value={flat.gait} onChange={(e) => setFlat({ ...flat, gait: e.target.value as 'walk' | 'run' })}>
                <option value="run">Ran</option>
                <option value="walk">Walked</option>
              </select>
            </Field>
          </div>
        </div>
        <div>
          <span className="label">Incline test (optional)</span>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <Field label="km"><input className="input" style={{ width: 80 }} inputMode="decimal" value={hill.km} onChange={(e) => setHill({ ...hill, km: e.target.value })} /></Field>
            <Field label="Time"><input className="input" style={{ width: 90 }} placeholder="11:00" value={hill.time} onChange={(e) => setHill({ ...hill, time: e.target.value })} /></Field>
            <Field label="kcal"><input className="input" style={{ width: 80 }} inputMode="numeric" value={hill.kcal} onChange={(e) => setHill({ ...hill, kcal: e.target.value })} /></Field>
            <Field label="Incline %"><input className="input" style={{ width: 70 }} inputMode="decimal" value={hill.incline} onChange={(e) => setHill({ ...hill, incline: e.target.value })} /></Field>
            <Field label="Gait">
              <select className="input" value={hill.gait} onChange={(e) => setHill({ ...hill, gait: e.target.value as 'walk' | 'run' })}>
                <option value="walk">Walked</option>
                <option value="run">Ran</option>
              </select>
            </Field>
          </div>
        </div>
      </div>
      {result && (
        <p className="small" data-testid="cal-result">
          This treadmill behaves like ACSM with a <strong>{result.kg} kg</strong> constant{hillOk ? <>, climb term × <strong>{result.climbFactor}</strong></> : null}.
          {!sane ? ' That is outside 30–120 kg: was a weight typed in, or a number misread? Check before saving.' : ''}
        </p>
      )}
      <div className="row" style={{ gap: 8 }}>
        <button className="btn btn-accent" disabled={!result || !sane} onClick={() => result && save({ ...result, calibratedOn: today }, `Treadmill calories calibrated: ${result.kg} kg`)} data-testid="cal-save">
          Save calibration
        </button>
        {config.treadmill.kcal && (
          <button className="btn" onClick={() => save(undefined, 'Treadmill calories: back to the Quick Start default')}>
            Back to the default
          </button>
        )}
      </div>
    </Panel>
  );
}
