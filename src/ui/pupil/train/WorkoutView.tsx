// One workout, step by step: safety first, the warm-up, each block with the runner's own sets, reps and effort,
// the coaching cues, a link to a vetted demonstration, and the wind-down.
import { useState } from 'react';
import { EFFORT, SAFETY, WARM_UP, WIND_DOWN, exercise, itemText, type Level, type Workout } from '../../../engine/winterCoach/library';

function DemoLink({ url, publisher, adFree }: { url: string; publisher: string; adFree: boolean }) {
  return (
    <a className="tw-demo" href={url} target="_blank" rel="noopener noreferrer">
      ▶ Watch: {publisher}
      {!adFree && <span className="tiny muted"> (YouTube player: adverts are possible)</span>}
    </a>
  );
}

export function WorkoutView({ workout, code, level, bodyweight, easy, onDone, onClose }: { workout: Workout; code: string; level: Level; bodyweight: boolean; easy: boolean; onDone: () => void; onClose: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const steps = workout.blocks.length + 2;
  return (
    <div className="tw" data-testid="workout-view">
      <div className="row-between">
        <h2 className="tw-title">
          <span className="tw-code">{code}</span> {workout.title}
        </h2>
        <button className="btn btn-sm" onClick={onClose}>
          Back
        </button>
      </div>
      <p className="small">{workout.goal}</p>
      {easy && <p className="tw-easy">Easier version today: one round less in every block, and stop each set with an extra rep or two in the tank.</p>}
      <details className="tw-safety" open>
        <summary>Safety: read before you start</summary>
        <ul>
          {SAFETY.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </details>
      <p className="small">
        <strong>Effort today:</strong> {EFFORT[level]}. Choose a weight that lets you finish every rep with good form.
      </p>

      <section className={`tw-block${ticked.has(0) ? ' done' : ''}`}>
        <h3>
          <label className="check">
            <input type="checkbox" checked={ticked.has(0)} onChange={() => setTicked((t) => new Set(t.has(0) ? [...t].filter((x) => x !== 0) : [...t, 0]))} /> {WARM_UP.title}
          </label>
        </h3>
        <ul className="small">
          {(workout.warmUp ?? WARM_UP.steps).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <DemoLink {...WARM_UP.video} />
      </section>

      {workout.blocks.map((b, i) => {
        const items = bodyweight ? (b.bodyweight ?? b.gym) : b.gym;
        const n = i + 1;
        return (
          <section key={b.title} className={`tw-block${ticked.has(n) ? ' done' : ''}`}>
            <h3>
              <label className="check">
                <input type="checkbox" checked={ticked.has(n)} onChange={() => setTicked((t) => new Set(t.has(n) ? [...t].filter((x) => x !== n) : [...t, n]))} /> {b.title}
                {b.minutes && !/min/.test(b.title) ? <span className="muted tiny"> · {b.minutes} min</span> : null}
              </label>
            </h3>
            {b.note && <p className="small tw-note">{b.note}</p>}
            {items.map((it) => {
              const e = exercise(it.ex);
              const t = itemText(it, level, bodyweight);
              const key = `${b.title}-${it.ex}`;
              return (
                <div key={key} className="tw-ex">
                  <button className="tw-ex-head" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}>
                    <strong>{t.name}</strong>
                    <span className="tw-rx">{t.rx}</span>
                  </button>
                  {open === key && (
                    <div className="tw-ex-body small">
                      {!bodyweight && e.bodyweight !== 'Same' && <div className="muted">Kit: {e.kit}. No kit: {e.bodyweight}.</div>}
                      <ul>
                        {e.cues.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                      {e.faults && <div className="muted">Watch for: {e.faults.join(' ')}</div>}
                      {e.caution && <div className="tw-caution">{e.caution}</div>}
                      {e.video && <DemoLink {...e.video} />}
                      {e.guide && <DemoLink {...e.guide} />}
                      <div className="tiny muted">For a demonstration, please ask a member of staff.</div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}

      <section className={`tw-block${ticked.has(steps - 1) ? ' done' : ''}`}>
        <h3>
          <label className="check">
            <input type="checkbox" checked={ticked.has(steps - 1)} onChange={() => setTicked((t) => new Set(t.has(steps - 1) ? [...t].filter((x) => x !== steps - 1) : [...t, steps - 1]))} /> {WIND_DOWN.title}
          </label>
        </h3>
        <ul className="small">
          {WIND_DOWN.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </section>
      <div className="tw-progress" aria-label={`${ticked.size} of ${steps} parts done`}>
        <div style={{ width: `${(100 * ticked.size) / steps}%` }} />
      </div>
      <button className="btn btn-accent btn-lg tw-finish" onClick={onDone} data-testid="workout-done">
        Done: log it
      </button>
      <p className="tiny muted">Source: {workout.source}, from the squad's research pack (youth strength and incline treadmill evidence). Information only, not medical advice.</p>
    </div>
  );
}
