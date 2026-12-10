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

/** The duty member of staff's cue card: one A4 page, kept at the gym desk. */
export function DutyStaffCard() {
  return (
    <section className="wc-page wc-duty" data-page="duty">
      <h1>On duty in the gym: the 60-second guide</h1>
      <p>Thank you for covering. Runners train here on their own or in pairs; your job is to credit sessions, keep it safe and keep it friendly. You do not need to coach.</p>
      <h2>1 · Crediting a session</h2>
      <ul>
        <li>Ask: <strong>“Which card and tier?”</strong> The answer is a code such as <strong>A2</strong> (it is on the card they used).</li>
        <li>On the gym tablet or your phone: Tasuki Cards → <strong>Gym desk</strong>: tick the names, choose the code, Save. Or write it on the paper Gym Log sheet.</li>
        <li>One session per runner per day counts; three a week is the most. Runners who logged it themselves in the app need nothing from you.</li>
      </ul>
      <h2>2 · Safety</h2>
      <ul>
        <li><strong>Pain is a stop sign.</strong> Anyone who says something hurts (not just “hard”) stops that exercise. Credit what they did and tell the coach. Never encourage “pushing through”.</li>
        <li>Treadmills: safety clip on, start at 0, hands off the rails, change the incline before the speed. One runner per treadmill.</li>
        <li>Plyometrics (pogos, landings) on the mats, in trainers, never on a hard floor in socks.</li>
        <li>Year 7–9 runners training in the holidays need a parent or staff member to know (the app asks them).</li>
      </ul>
      <h2>3 · What to say</h2>
      <ul>
        <li>Praise the doing, not the body: <em>“Nice, that’s one toward spring-ready.”</em> <em>“Good control on those lowers.”</em></li>
        <li>No comments on weight, shape or food. Treadmill calories are only used to work out the climb; nobody types their weight in (Quick Start).</li>
        <li>No comparing runners, no lists of who has or has not trained. The wall screen shows only the squad’s total, on purpose.</li>
      </ul>
      <h2>4 · The wall screen</h2>
      <p>On the gym tablet or TV, open Tasuki Cards → Gym desk → <strong>Gym wall screen</strong>. It has a big interval timer (Space starts it), a calf-raise tempo bar, the squad’s kilometres and this week’s coach dispatch. Press F for full screen.</p>
      <h2>5 · If you are worried about a runner</h2>
      <p>Follow the school’s safeguarding procedure and tell the Designated Safeguarding Lead the same day. The app has no private messaging: coaches and runners only exchange preset questions and answers about logs.</p>
      <p className="wc-small">Keep this page at the gym desk. The workout cards that follow are the same ones the app suggests.</p>
    </section>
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
      <DutyStaffCard />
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
