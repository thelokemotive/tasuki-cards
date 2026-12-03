// Train (Winter Coach): the pupil's own winter coach. Today's card picked for them (their level, their sport,
// what they did this week, which quality is slipping most), how their Winter Form is holding, logging a session
// or a run, and the coach's questions. Design rules from the research pack: flexible weekly target with rest
// built in, loss shown honestly but never shamed, informational feedback, choice, no public ranking, no
// reminders at night. See DECISIONS.md, "Winter Coach".
import './train.css';
import { useEffect, useMemo, useState } from 'react';
import { useData } from '../../data/DataContext';
import { useAccount } from '../../cloud/account';
import { useToast } from '../../components/Toast';
import { Panel } from '../../components/common';
import { useLocal, useMyCard } from '../local';
import { buzz, chime } from '../juice';
import { displayName } from '../../../engine/display';
import { addDays, daysBetween, formatShortDate } from '../../../engine/dates';
import { formToday, isHolidayWeek, type StatForm } from '../../../engine/winterCoach/athlete';
import { maturityOf, QUALITIES, QUALITY_LABEL, type Sport } from '../../../engine/winterCoach/form';
import { suggest, trainingLevel, type DoneSession, type Readiness } from '../../../engine/winterCoach/plan';
import { WORKOUTS, type Workout } from '../../../engine/winterCoach/library';
import { checkTrainLog, trainLogPerformance, type NewTrainLog, type TrainLog } from '../../../engine/winterCoach/logs';
import { WorkoutView } from './WorkoutView';

const STAT_NAME: Record<string, string> = { END: 'Endurance', SPD: 'Speed', CLB: 'Climbing', DSC: 'Descending', ARM: 'Armour' };

const TUTORIAL = [
  { title: 'Your Winter Form', text: 'Each stat on your card has a Winter Form: how much of it you are keeping while you ski. Without training it fades, some things fast (your Achilles in weeks), some slowly (strength).' },
  { title: 'Two sessions a week keep it', text: 'Twenty to thirty minutes, twice a week, on different days. The app picks today’s card for you from your level, your sport and what you did this week. You can always choose another.' },
  { title: 'Do it, then log it', text: 'Follow the card, then tap Done: how hard it felt and whether anything hurt. No phone in the gym? Tell the member of staff on duty which card you did.' },
  { title: 'Safe and honest', text: 'Ask a member of staff for a demonstration. Stop if anything hurts sharply. Rest days are part of training: the most that counts is three sessions a week.' },
];

function Tutorial({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const step = TUTORIAL[i];
  return (
    <div className="tt-overlay" role="dialog" aria-modal="true" aria-label="How Train works">
      <div className="tt-card">
        <div className="tt-dots">
          {TUTORIAL.map((_, j) => (
            <span key={j} className={j === i ? 'on' : ''} />
          ))}
        </div>
        <h2>{step.title}</h2>
        <p>{step.text}</p>
        <div className="row-between">
          <button className="btn" onClick={onDone}>
            Skip
          </button>
          <button className="btn btn-primary" onClick={() => (i < TUTORIAL.length - 1 ? setI(i + 1) : onDone())} data-testid="tutorial-next">
            {i < TUTORIAL.length - 1 ? 'Next' : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** One stat's Winter Form: frosted when it has slipped below the card rating. */
function StatRow({ s }: { s: StatForm }) {
  const slipped = s.now < s.rating;
  const kept = Math.max(0, Math.min(100, Math.round((100 * (s.now - 40)) / Math.max(1, s.rating - 40))));
  return (
    <div className={`tf-row${slipped ? ' frosty' : ''}`}>
      <div className="tf-name">
        {STAT_NAME[s.stat]} <span className="muted tiny">{s.stat}</span>
      </div>
      <div className="tf-bar" aria-hidden="true">
        <div style={{ width: `${kept}%` }} />
      </div>
      <div className="tf-num">
        <strong>{s.now}</strong>
        <span className="muted tiny"> / {s.rating}</span>
      </div>
      <div className="tf-fore small">
        Keep it up: <strong>{s.keep}</strong> in 2 weeks · stop: {s.skip}
      </div>
    </div>
  );
}

export function TrainPage() {
  const { derived, config, today, commit } = useData();
  const account = useAccount();
  const toast = useToast();
  const [me, setMe] = useMyCard();
  const [tutorialSeen, setTutorialSeen] = useLocal('tasuki.train.tutorial');
  const [prefsRaw, setPrefsRaw] = useLocal(`tasuki.train.prefs.${me}`);
  const [readyRaw, setReadyRaw] = useLocal(`tasuki.train.ready.${me}.${today}`);
  const [seenRaw, setSeenRaw] = useLocal(`tasuki.train.seen.${me}`);
  const [pending, setPending] = useState<TrainLog[]>([]);
  const [doing, setDoing] = useState<{ workout: Workout; tier: 1 | 2 | 3 } | null>(null);
  const [logging, setLogging] = useState<{ workout?: Workout; tier?: 1 | 2 | 3; run?: boolean } | null>(null);
  const [moment, setMoment] = useState<{ kind: 'up' | 'down'; text: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const d = me ? derived.athletes.get(me) : undefined;
  const prefs = useMemo(() => {
    try {
      return { sport: undefined as Sport | undefined, bodyweight: false, ...(prefsRaw ? JSON.parse(prefsRaw) : {}) };
    } catch {
      return { sport: undefined as Sport | undefined, bodyweight: false };
    }
  }, [prefsRaw]);
  const readiness: Readiness | undefined = useMemo(() => {
    try {
      return readyRaw ? (JSON.parse(readyRaw) as Readiness) : undefined;
    } catch {
      return undefined;
    }
  }, [readyRaw]);
  const send = account?.viewer && !account.preview ? account.train : undefined;

  useEffect(() => {
    if (send) send.mine().then(setPending, () => setPending([]));
  }, [send]);

  const cards = useMemo(() => [...derived.athletes.values()].filter((x) => x.athlete.active && x.form).sort((a, b) => displayName(a.athlete).localeCompare(displayName(b.athlete))), [derived]);

  const pendingDone: DoneSession[] = pending.map((p) => ({ date: p.date, workout: p.workout, card: p.card, effort: p.effort, minutes: p.minutes, hurt: p.hurt }));
  const view = useMemo(() => (d?.form ? formToday(d.form, pendingDone, today, config.winter.season.end) : undefined), [d, pendingDone, today, config]); // eslint-disable-line react-hooks/exhaustive-deps

  // Woohoo or gentle frost: compare with what this phone showed last time (only this runner ever sees it).
  useEffect(() => {
    if (!view || !me) return;
    const now = Object.fromEntries(view.stats.map((s) => [s.stat, s.now]));
    let before: Record<string, number> = {};
    try {
      before = seenRaw ? JSON.parse(seenRaw) : {};
    } catch {
      before = {};
    }
    const ups = view.stats.filter((s) => before[s.stat] != null && s.now > before[s.stat]);
    const downs = view.stats.filter((s) => before[s.stat] != null && s.now < before[s.stat]);
    if (ups.length) {
      setMoment({ kind: 'up', text: ups.map((s) => `${STAT_NAME[s.stat]} ${before[s.stat]} → ${s.now}`).join(' · ') });
      chime('big');
      buzz([30, 40, 60]);
    } else if (downs.length) {
      setMoment({ kind: 'down', text: downs.map((s) => `${STAT_NAME[s.stat]} cooled ${before[s.stat]} → ${s.now}`).join(' · ') });
    }
    if (JSON.stringify(now) !== JSON.stringify(before)) setSeenRaw(JSON.stringify(now));
  }, [view, me]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me || !d || picking) {
    return (
      <Panel title="Train: which card is yours?">
        <p className="small muted">Pick your card once; this phone remembers it.</p>
        <div className="tc-pick">
          {cards.map((x) => (
            <button
              key={x.athlete.id}
              className="btn"
              onClick={() => {
                setMe(x.athlete.id);
                setPicking(false);
              }}
            >
              {displayName(x.athlete)}
            </button>
          ))}
        </div>
        {!cards.length && <p className="muted">Winter Coach starts with the White Season ({formatShortDate(config.winter.season.start)}).</p>}
      </Panel>
    );
  }
  if (!d.form || !view) {
    return (
      <Panel title="Train">
        <p>Winter Coach starts with the White Season on {formatShortDate(config.winter.season.start)}, for everyone on the winter roster.</p>
      </Panel>
    );
  }

  const a = d.athlete;
  const sport: Sport = prefs.sport ?? a.winterSport ?? d.form.sport;
  const maturity = d.form.maturity ?? maturityOf(a.yearGroup, a.sex);
  const plates = { ankle: d.ratings.arm.ankle, calf: d.ratings.arm.calf, control: d.ratings.arm.control };
  const planAthlete = { yearGroup: a.yearGroup, sex: a.sex, summitPass: !!a.summitPass, plates, fiveKSec: d.prediction?.predictedSec };
  const holiday = isHolidayWeek(today, config);
  const done = [...d.form.done, ...pendingDone.filter((p) => p.date > d.form!.asOf)];
  const sug = suggest({ athlete: planAthlete, maturity, sport, today, done, readiness, bodyweightOnly: prefs.bodyweight, holiday, form: view.state, weeklyTarget: config.winter.minDaysPerWeek, weeklyCap: config.winter.weeklyCap });
  const { level } = trainingLevel(planAthlete, maturity);
  const savePrefs = (p: Partial<typeof prefs>) => setPrefsRaw(JSON.stringify({ ...prefs, ...p }));
  const weekDays = sug.doneThisWeek;
  const steps = [!!readiness, weekDays >= 1, weekDays >= 2];
  const slipping = view.stats.filter((s) => s.now < s.rating);
  const lowest = QUALITIES.reduce((lo, q) => (view.state[q] < view.state[lo] ? q : lo), QUALITIES[0]);

  if (doing) {
    return (
      <WorkoutView
        workout={doing.workout}
        code={`${doing.workout.card}${doing.tier}`}
        level={doing.tier === 3 ? 4 : doing.tier === 1 ? 1 : (Math.min(3, Math.max(2, level)) as 2 | 3)}
        bodyweight={prefs.bodyweight || holiday}
        easy={sug.easy}
        onClose={() => setDoing(null)}
        onDone={() => {
          setLogging({ workout: doing.workout, tier: doing.tier });
          setDoing(null);
        }}
      />
    );
  }

  const submit = async (log: NewTrainLog) => {
    const problems = checkTrainLog(log, today);
    if (problems.length) return toast(problems.join(' '), 'err');
    const gain = view.withOne.filter((s) => s.keep > s.skip);
    try {
      if (send) {
        await send.submit([log]);
        setPending(await send.mine());
      } else if (!account?.viewer) {
        const p = trainLogPerformance({ ...log, id: `coach-${Date.now()}`, uid: 'coach' }, config, new Date().toISOString());
        await commit({ put: { performances: [{ ...p, source: 'coach', gym: { ...p.gym!, loggedBy: 'coach' } }] } });
      } else {
        toast('Preview: nothing is sent.', 'ok');
      }
      setLogging(null);
      chime('moment');
      buzz([20, 30, 40]);
      setMoment({ kind: 'up', text: gain.length ? `Logged! This session saves ${gain.map((s) => `${s.stat} +${s.keep - s.skip}`).join(', ')} over the next week.` : 'Logged! Your Winter Form is holding.' });
      if (log.hurt) toast('Thanks for saying. Rest it, and the coach will check in. Sharp or pinpoint bone pain: no running or jumping until you have spoken to the coach.', 'ok');
    } catch (e) {
      toast(`Not sent: ${e instanceof Error ? e.message : String(e)}`, 'err');
    }
  };

  return (
    <div className="stack train">
      {!tutorialSeen && <Tutorial onDone={() => setTutorialSeen('1')} />}
      {moment && (
        <div className={`tm-moment tm-${moment.kind}`} role="status" onClick={() => setMoment(null)}>
          <div className="tm-icon" aria-hidden="true">
            {moment.kind === 'up' ? '🔥' : '❄️'}
          </div>
          <div>
            <strong>{moment.kind === 'up' ? 'Woohoo!' : 'A bit of frost'}</strong>
            <div>{moment.text}</div>
            {moment.kind === 'down' && <div className="small">One session this week thaws it. Your card rating is safe; this is your Winter Form.</div>}
          </div>
        </div>
      )}

      <div className="tr-head">
        <div>
          <h1 className="tr-hello">Hi {a.preferredName || displayName(a)}</h1>
          <div className="small muted">
            {holiday ? 'Holiday week: home cards and runs count.' : 'Two sessions on different days this week keep your Winter Shield on.'}{' '}
            <button className="linkish" onClick={() => setTutorialSeen(null)}>
              How it works
            </button>{' '}
            ·{' '}
            <button className="linkish" onClick={() => setPicking(true)}>
              Not you?
            </button>
          </div>
        </div>
        <div className="tr-week" aria-label={`This week: ${weekDays} of ${sug.target} sessions`}>
          {steps.map((on, i) => (
            <span key={i} className={on ? 'on' : ''} title={i === 0 ? 'Check-in' : `Session ${i}`}>
              {i === 0 ? '✓' : i}
            </span>
          ))}
        </div>
      </div>

      {!readiness && sug.rest == null && (
        <Panel title="Quick check-in (3 taps)">
          <ReadinessForm onSave={(r) => setReadyRaw(JSON.stringify(r))} />
        </Panel>
      )}

      <Panel title={sug.rest ? 'Today: rest' : `Today's card: ${sug.code ?? ''}`}>
        {sug.rest ? (
          <p>
            {sug.rest} <span className="muted">{sug.why.join(' ')}</span>
          </p>
        ) : sug.workout ? (
          <>
            <h2 className="tr-card">
              <span className="tw-code">{sug.code}</span> {sug.workout.title} <span className="muted small">· {sug.workout.minutes} min</span>
            </h2>
            <ul className="small">
              {sug.why.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
            <div className="row">
              <button className="btn btn-accent btn-lg" onClick={() => setDoing({ workout: sug.workout!, tier: sug.tier })} data-testid="start-workout">
                Start
              </button>
              <button className="btn" onClick={() => setLogging({ workout: sug.workout, tier: sug.tier })}>
                Already done it: log it
              </button>
            </div>
          </>
        ) : null}
        <details className="tr-more">
          <summary>Choose a different card</summary>
          <div className="tc-pick">
            {[...sug.alternatives, ...WORKOUTS.filter((w) => w.card === 'H' && !sug.alternatives.includes(w))].map((w) => (
              <button key={w.id} className="btn" onClick={() => setDoing({ workout: w, tier: w.tiers.includes(sug.tier) ? sug.tier : w.tiers[0] })}>
                <strong>{w.card}</strong> {w.title}
              </button>
            ))}
          </div>
        </details>
        <div className="row small" style={{ marginTop: 8 }}>
          <label>
            On the snow I…{' '}
            <select className="select" style={{ width: 'auto' }} value={sport} onChange={(e) => savePrefs({ sport: e.target.value as Sport })}>
              <option value="ski">ski</option>
              <option value="snowboard">snowboard</option>
              <option value="none">neither</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.bodyweight} onChange={(e) => savePrefs({ bodyweight: e.target.checked })} /> No equipment (bodyweight only)
          </label>
          <button className="btn btn-sm" onClick={() => setLogging({ run: true })}>
            Log a run outside
          </button>
        </div>
      </Panel>

      {logging && (
        <Panel title={logging.run ? 'Log a run outside' : `Log: ${logging.workout?.card ?? ''}${logging.tier ?? ''} ${logging.workout?.title ?? ''}`}>
          <LogForm
            today={today}
            minutes={logging.workout?.minutes ?? 25}
            run={!!logging.run}
            onCancel={() => setLogging(null)}
            onSend={(f) =>
              submit({
                athleteId: a.id,
                date: f.date,
                kind: logging.run ? 'run' : 'gym',
                card: logging.run ? 'R' : logging.workout!.card,
                ...(logging.run ? {} : { workout: logging.workout!.id, tier: logging.tier }),
                minutes: f.minutes,
                effort: f.effort,
                hurt: f.hurt,
                ...(f.km ? { km: f.km } : {}),
                ...(prefs.bodyweight || holiday ? { bodyweight: true } : {}),
                sport,
                by: 'pupil',
              })
            }
          />
        </Panel>
      )}

      <Panel title="Your Winter Form">
        <p className="small muted" style={{ marginTop: 0 }}>
          An estimate from sports-science research on how fitness fades and holds (it is not a test). Your card ratings do not change: this shows what you are keeping. The spring time trial is the real test.
        </p>
        {view.stats.map((s) => (
          <StatRow key={s.stat} s={s} />
        ))}
        {slipping.length > 0 && (
          <p className="small">
            Slipping most: <strong>{QUALITY_LABEL[lowest]}</strong> ({Math.round(view.state[lowest] * 100)}% of your autumn level).{' '}
            {['achilles', 'strength', 'power', 'patellar'].includes(lowest) ? 'An Armour or Ski Fix card brings it back.' : 'An Engine card brings it back.'}
          </p>
        )}
        {d.form.tendonAlert && <p className="small tw-caution">Your legs are strong from skiing but your Achilles has had no running load: do your calf raises and pogos so spring running does not hurt.</p>}
        {d.form.anchoredOn && (d.form.anchorGain ?? 0) > 0 && (
          <p className="small">🚀 Your treadmill test on {formatShortDate(d.form.anchoredOn)} was faster than the model expected: speed reset to {Math.round((1 + d.form.anchorGain!) * 100)}%.</p>
        )}
        <details className="small">
          <summary>If you stopped now, by the spring</summary>
          <p>{view.stats.map((s) => `${STAT_NAME[s.stat]} ${s.rating} → about ${s.spring}`).join(' · ')}. Two short sessions a week keep almost all of it (research: 94–100%).</p>
        </details>
      </Panel>

      {pending.length > 0 && (
        <Panel title="Waiting for the coach">
          {pending.map((p) => (
            <PendingRow key={p.id} log={p} onReply={async (text) => {
              await send?.reply(p.id, text);
              setPending(await send!.mine());
            }} />
          ))}
        </Panel>
      )}
    </div>
  );
}

function ReadinessForm({ onSave }: { onSave: (r: Readiness) => void }) {
  const [sleptWell, setSlept] = useState<boolean | null>(null);
  const [soreness, setSore] = useState<number | null>(null);
  const [exams, setExams] = useState(false);
  return (
    <div className="tr-ready">
      <div>
        Slept 8 hours or more?{' '}
        <button className={`btn btn-sm ${sleptWell === true ? 'btn-primary' : ''}`} onClick={() => setSlept(true)}>Yes</button>{' '}
        <button className={`btn btn-sm ${sleptWell === false ? 'btn-primary' : ''}`} onClick={() => setSlept(false)}>No</button>
      </div>
      <div>
        Legs:{' '}
        {['😀 fresh', '🙂', '😐', '😣', '😖 very sore'].map((l, i) => (
          <button key={l} className={`btn btn-sm ${soreness === i + 1 ? 'btn-primary' : ''}`} onClick={() => setSore(i + 1)}>
            {l}
          </button>
        ))}
      </div>
      <label className="check">
        <input type="checkbox" checked={exams} onChange={(e) => setExams(e.target.checked)} /> Exam week
      </label>
      <button className="btn btn-primary" disabled={sleptWell == null || soreness == null} onClick={() => onSave({ sleptWell: !!sleptWell, soreness: soreness ?? 1, exams })}>
        Done
      </button>
    </div>
  );
}

function LogForm({ today, minutes, run, onSend, onCancel }: { today: string; minutes: number; run: boolean; onSend: (f: { date: string; minutes: number; effort: number; hurt: boolean; km?: number }) => void; onCancel: () => void }) {
  const [date, setDate] = useState(today);
  const [mins, setMins] = useState(String(minutes));
  const [effort, setEffort] = useState<number | null>(null);
  const [hurt, setHurt] = useState<boolean | null>(null);
  const [km, setKm] = useState('');
  const faces = ['0 rest', '1–2 very easy', '3–4 easy', '5–6 somewhat hard', '7–8 hard', '9–10 flat out'];
  const values = [0, 2, 4, 6, 8, 10];
  return (
    <div className="tr-log">
      <div className="row">
        <label className="small">
          Date <input className="input" type="date" value={date} max={today} min={addDays(today, -14)} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="small">
          Minutes <input className="input" type="number" min={1} max={240} value={mins} onChange={(e) => setMins(e.target.value)} style={{ width: 90 }} />
        </label>
        {run && (
          <label className="small">
            km (optional) <input className="input" type="number" step="0.1" min={0} value={km} onChange={(e) => setKm(e.target.value)} style={{ width: 90 }} />
          </label>
        )}
      </div>
      <div className="small">How hard did the whole session feel?</div>
      <div className="tc-pick">
        {faces.map((f, i) => (
          <button key={f} className={`btn btn-sm ${effort === values[i] ? 'btn-primary' : ''}`} onClick={() => setEffort(values[i])}>
            {f}
          </button>
        ))}
      </div>
      <div className="small">Did anything hurt?</div>
      <div className="row">
        <button className={`btn btn-sm ${hurt === false ? 'btn-primary' : ''}`} onClick={() => setHurt(false)}>No</button>
        <button className={`btn btn-sm ${hurt === true ? 'btn-primary' : ''}`} onClick={() => setHurt(true)}>Yes</button>
      </div>
      {hurt && <p className="small tw-caution">Rest it and tell a parent or the member of staff. The coach will check in. Pinpoint bone pain, or pain below the kneecap or at the back of the heel above 2/10: no running or jumping until you have spoken to the coach.</p>}
      <div className="row">
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn btn-accent" disabled={effort == null || hurt == null || !(Number(mins) > 0)} onClick={() => onSend({ date, minutes: Math.round(Number(mins)), effort: effort!, hurt: !!hurt, ...(Number(km) > 0 ? { km: Number(km) } : {}) })} data-testid="send-log">
          Send
        </button>
      </div>
    </div>
  );
}

function PendingRow({ log, onReply }: { log: TrainLog; onReply: (text: string) => Promise<void> }) {
  const [text, setText] = useState(log.reply ?? '');
  const w = log.workout ? WORKOUTS.find((x) => x.id === log.workout) : undefined;
  return (
    <div className="tr-pending">
      <div>
        {formatShortDate(log.date)} · {log.card === 'R' ? 'Run outside' : `${log.card}${log.tier ?? ''} ${w?.title ?? ''}`} · {log.minutes} min{' '}
        <span className="muted tiny">({daysBetween(log.date, log.at?.slice(0, 10) ?? log.date) >= 0 ? 'waiting' : ''})</span>
      </div>
      {log.query && (
        <div className="small">
          <strong>Coach asks:</strong> {log.query}
          <div className="row">
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer" maxLength={300} />
            <button className="btn btn-sm" disabled={!text.trim()} onClick={() => onReply(text.trim())}>
              Reply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
