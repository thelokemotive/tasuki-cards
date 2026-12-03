// The laminated workout pack: one A4 page per Winter Coach card, with the gym and bodyweight versions side by
// side and the sets × reps for each tier, the warm-up, the wind-down and the safety rules. The same cards the
// app suggests, so a runner without a phone picks one up and the member of staff credits its code.
import './workoutCards.css';
import { EFFORT, SAFETY, WARM_UP, WIND_DOWN, exercise, itemText, type Level, type Workout } from '../../engine/winterCoach/library';
import type { Config } from '../../engine/config';

const tierLevel = (t: 1 | 2 | 3): Level[] => (t === 1 ? [1] : t === 2 ? [2, 3] : [4]);

function Block({ w, bodyweight }: { w: Workout; bodyweight: boolean }) {
  return (
    <div className="wc-col">
      <h3>{bodyweight ? 'No equipment' : 'Gym'}</h3>
      {w.blocks.map((b) => (
        <div key={b.title} className="wc-block">
          <div className="wc-block-title">
            {b.title}
            {b.minutes && !/min/.test(b.title) ? ` · ${b.minutes} min` : ''}
          </div>
          {(bodyweight ? (b.bodyweight ?? b.gym) : b.gym).map((it) => {
            const e = exercise(it.ex);
            return (
              <div key={it.ex + (it.text ?? '')} className="wc-ex">
                <strong>{itemText(it, 2, bodyweight).name}</strong>
                {it.text ? (
                  <div>{it.text}</div>
                ) : (
                  <div className="wc-rx">
                    {w.tiers.map((t) => (
                      <span key={t}>
                        <em>{t}</em> {tierLevel(t).map((l) => e.rx[l - 1]).join(' / ')}
                      </span>
                    ))}
                  </div>
                )}
                {!bodyweight && <div className="wc-cue">{e.cues[0]}</div>}
              </div>
            );
          })}
          {b.note && <div className="wc-note">{b.note}</div>}
        </div>
      ))}
    </div>
  );
}

export function WorkoutCards({ workouts, config }: { workouts: Workout[]; config: Config }) {
  const tn = config.winter.tierNames;
  return (
    <div className="wc-sheets">
      <section className="wc-page">
        <h1>Winter Coach workout cards</h1>
        <p>
          Pick up your card, do it, then tell the member of staff on duty its <strong>code</strong> (the letter and your tier, e.g. <strong>A2</strong>) or log it in the app (Train).
          Two sessions a week on different days keep your Winter Form; three is the most that counts.
        </p>
        <h2>Tiers</h2>
        <p>
          <strong>1 {tn[0]}</strong>: {EFFORT[1]}. <strong>2 {tn[1]}</strong>: {EFFORT[2]} (L2) or {EFFORT[3].toLowerCase()} (L3). <strong>3 {tn[2]}</strong> (▲ Summit pass only): {EFFORT[4]}.
        </p>
        <h2>Cards</h2>
        <ul>
          {workouts.map((w) => (
            <li key={w.id}>
              <strong>
                {w.tiers.map((t) => `${w.card}${t}`).join(' ')}
              </strong>{' '}
              {w.title} ({w.minutes} min){w.sport ? ` · ${w.sport === 'ski' ? 'skiers' : 'snowboarders'}` : ''}
            </li>
          ))}
        </ul>
        <h2>Safety</h2>
        <ul>
          {SAFETY.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <p className="wc-small">Videos for every exercise are linked in the app (Train → Start → tap an exercise). Sources: the squad’s research pack (youth strength and conditioning; incline treadmill training).</p>
      </section>
      {workouts.map((w) => (
        <section key={w.id} className="wc-page" data-workout={w.id}>
          <header className="wc-head">
            <div className="wc-codes">
              {w.tiers.map((t) => (
                <span key={t}>
                  {w.card}
                  {t}
                </span>
              ))}
            </div>
            <div>
              <h1>{w.title}</h1>
              <div className="wc-sub">
                {w.minutes} min · {w.goal}
              </div>
            </div>
          </header>
          <div className="wc-warm">
            <strong>{WARM_UP.title}.</strong> {WARM_UP.steps.join(' ')}
          </div>
          <div className="wc-cols">
            <Block w={w} bodyweight={false} />
            <Block w={w} bodyweight />
          </div>
          <div className="wc-warm">
            <strong>{WIND_DOWN.title}.</strong> {WIND_DOWN.steps.join(' ')}
          </div>
          <footer className="wc-foot">
            For a demonstration, please ask a member of staff. Information only, not medical advice. Stop and tell staff if anything hurts sharply. Tiers: 1 {tn[0]} · 2 {tn[1]} · 3 {tn[2]} (▲ only).
          </footer>
        </section>
      ))}
    </div>
  );
}
