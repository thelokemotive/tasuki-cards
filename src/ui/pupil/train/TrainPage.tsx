// Train (Winter Coach): the pupil's own winter coach, for holidays and term alike. Today's card picked for
// them, run as a guided session (Play Mode) or read as a card; runs logged from a watch file, a treadmill photo
// or by hand; the squad's Hakone chapter and the coach's weekly voice note; Trail Craft skills and private skill
// checks; and how ready they are for the spring trails. Design rules from the research pack: flexible weekly
// target with rest built in, gains not losses (Spring Trail Readiness, Dec 2026), informational feedback,
// choice, no public ranking, no reminders at night, no private messaging. See DECISIONS.md, "Winter Coach" and
// "Play Mode and the engagement layer".
import './train.css';
import './play.css';
import { useEffect, useMemo, useState } from 'react';
import { useData } from '../../data/DataContext';
import { useAccount } from '../../cloud/account';
import { useToast } from '../../components/Toast';
import { Panel } from '../../components/common';
import { Link } from '../../router';
import { useLocal, useMyCard } from '../local';
import { buzz, chime } from '../juice';
import { SpiritPortrait } from '../../art/Spirits';
import { displayName } from '../../../engine/display';
import { addDays, formatShortDate } from '../../../engine/dates';
import { formToday, isHolidayWeek, type StatForm } from '../../../engine/winterCoach/athlete';
import { maturityOf, QUALITIES, QUALITY_LABEL, type Sport } from '../../../engine/winterCoach/form';
import { suggest, trainingLevel, type DoneSession, type Readiness } from '../../../engine/winterCoach/plan';
import { KNEE_CARE_RULES, kneeSafe, WORKOUTS, type Level, type Workout } from '../../../engine/winterCoach/library';
import { checkTrainLog, questionText, trainLogPerformance, TRAIN_ANSWERS, type NewTrainLog, type TrainAnswer, type TrainLog } from '../../../engine/winterCoach/logs';
import { chapterAt, trailCraft, type CraftEvents } from '../../../engine/winterCoach/story';
import { WorkoutView } from './WorkoutView';
import { PlayMode, type PlayResult } from './PlayMode';
import { RunUpload, type PickedRun } from './RunUpload';
import { DispatchPill } from './Dispatch';
import { HolidayCoach } from './HolidayCoach';
import { FeelPicker, FieldTestBox, useSendFeedback } from '../../feedback/FeedbackBits';
import type { Feel } from '../../../engine/feedback';
import { balanceChecksApart, SkillChecks, type CheckResult } from './SkillChecks';

const STAT_NAME: Record<string, string> = { END: 'Endurance', SPD: 'Speed', CLB: 'Climbing', DSC: 'Descending', ARM: 'Armour' };

const TUTORIAL = [
  { title: 'Spring Trail Readiness', text: 'Each stat on your card has a readiness bar: how much of it you are carrying into the spring trails. Every session tops it up, and skiing alone misses some things (your Achilles, your springs).' },
  { title: 'Two sessions a week', text: 'Twenty to thirty minutes, twice a week, on different days. The app picks today’s card from your level, your sport and your week. You can always choose another.' },
  { title: 'Press Start and follow', text: 'Play Mode times every set and rest, shows each exercise moving, and chimes over your music. No phone in the gym? The cards and the wall screen work the same way.' },
  { title: 'Runs count too', text: 'Holiday run? Upload the file from your watch or phone, or a photo of the treadmill. Every session moves the squad’s tasuki along the Hakone route.' },
  { title: 'Safe and honest', text: 'Ask a member of staff for a demonstration. Stop if anything hurts sharply. Rest days are training: the most that counts is three sessions a week.' },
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

/** One stat. Readiness framing: how ready, and what keeping going adds. Loss framing: frost when it slips. */
function StatRow({ s, readiness }: { s: StatForm; readiness: boolean }) {
  const slipped = s.now < s.rating;
  const kept = Math.max(0, Math.min(100, Math.round((100 * (s.now - 40)) / Math.max(1, s.rating - 40))));
  return (
    <div className={`tf-row${slipped && !readiness ? ' frosty' : ''}`}>
      <div className="tf-name">
        {STAT_NAME[s.stat]} <span className="muted tiny">{s.stat}</span>
      </div>
      <div className="tf-bar" aria-hidden="true">
        <div style={{ width: `${kept}%` }} />
      </div>
      <div className="tf-num">
        {readiness ? (
          <strong>{kept}%</strong>
        ) : (
          <>
            <strong>{s.now}</strong>
            <span className="muted tiny"> / {s.rating}</span>
          </>
        )}
      </div>
      <div className="tf-fore small">
        {readiness ? (
          <>
            Spring-ready {s.now} of {s.rating}
            {s.keep > s.now ? (
              <>
                {' '}
                · two sessions a week → <strong>{s.keep}</strong> in 2 weeks
              </>
            ) : (
              ' · two sessions a week hold it'
            )}
          </>
        ) : (
          <>
            Keep it up: <strong>{s.keep}</strong> in 2 weeks · stop: {s.skip}
          </>
        )}
      </div>
    </div>
  );
}

function readJson<T>(raw: string | null, fallback: T): T {
  try {
    if (!raw) return fallback;
    const v = JSON.parse(raw) as T;
    return Array.isArray(fallback) ? (Array.isArray(v) ? v : fallback) : ({ ...fallback, ...v } as T);
  } catch {
    return fallback;
  }
}

const yearNum = (y: string) => Number(/^Y(\d+)$/.exec(y)?.[1] ?? 13);

export function TrainPage() {
  const { derived, config, today, commit } = useData();
  const account = useAccount();
  const toast = useToast();
  const [me, setMe] = useMyCard();
  const [tutorialSeen, setTutorialSeen] = useLocal('tasuki.train.tutorial');
  const [prefsRaw, setPrefsRaw] = useLocal(`tasuki.train.prefs.${me}`);
  const [readyRaw, setReadyRaw] = useLocal(`tasuki.train.ready.${me}.${today}`);
  const [seenRaw, setSeenRaw] = useLocal(`tasuki.train.seen.${me}`);
  const [craftRaw, setCraftRaw] = useLocal(`tasuki.train.craft.${me}`);
  const [checksRaw] = useLocal(`tasuki.checks.${me}`);
  const [pending, setPending] = useState<TrainLog[]>([]);
  const [playing, setPlaying] = useState<{ workout: Workout; tier: 1 | 2 | 3 } | null>(null);
  const [reading, setReading] = useState<{ workout: Workout; tier: 1 | 2 | 3 } | null>(null);
  const [logging, setLogging] = useState<{ workout?: Workout; tier?: 1 | 2 | 3; run?: boolean; file?: PickedRun; play?: PlayResult } | null>(null);
  const [runTab, setRunTab] = useState(false);
  const [moment, setMoment] = useState<{ kind: 'up' | 'down'; text: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const d = me ? derived.athletes.get(me) : undefined;
  const readinessFraming = (config.winter.framing ?? 'readiness') === 'readiness';
  const prefs = useMemo(() => readJson(prefsRaw, { sport: undefined as Sport | undefined, bodyweight: false, kneeCare: false, gymAtHome: false }), [prefsRaw]);
  const readiness: Readiness | undefined = useMemo(() => (readyRaw ? readJson<Readiness>(readyRaw, { sleptWell: true, soreness: 1, exams: false }) : undefined), [readyRaw]);
  const events: CraftEvents = useMemo(() => readJson<CraftEvents>(craftRaw, {}), [craftRaw]);
  const bump = (k: keyof CraftEvents) => setCraftRaw(JSON.stringify({ ...events, [k]: (events[k] ?? 0) + 1 }));
  const send = account?.viewer && !account.preview ? account.train : undefined;
  const feedback = useSendFeedback();

  useEffect(() => {
    if (send) send.mine().then(setPending, () => setPending([]));
  }, [send]);

  const cards = useMemo(() => [...derived.athletes.values()].filter((x) => x.athlete.active && x.form).sort((a, b) => displayName(a.athlete).localeCompare(displayName(b.athlete))), [derived]);

  const pendingDone: DoneSession[] = pending.map((p) => ({ date: p.date, workout: p.workout, card: p.card, effort: p.effort, minutes: p.minutes, hurt: p.hurt, ...(p.km ? { km: p.km } : {}), ...(p.climbM ? { climbM: p.climbM } : {}) }));
  const view = useMemo(() => (d?.form ? formToday(d.form, pendingDone, today, config.winter.season.end) : undefined), [d, pendingDone, today, config]); // eslint-disable-line react-hooks/exhaustive-deps

  // Woohoo when a stat goes up since this phone last looked (only this runner ever sees it). In readiness
  // framing a dip is not announced: the bar and "what two sessions add" say it without a pop-up.
  useEffect(() => {
    if (!view || !me) return;
    const now = Object.fromEntries(view.stats.map((s) => [s.stat, s.now]));
    const before = readJson<Record<string, number>>(seenRaw, {});
    const ups = view.stats.filter((s) => before[s.stat] != null && s.now > before[s.stat]);
    const downs = view.stats.filter((s) => before[s.stat] != null && s.now < before[s.stat]);
    if (ups.length) {
      setMoment({ kind: 'up', text: ups.map((s) => `${STAT_NAME[s.stat]} ${before[s.stat]} → ${s.now}`).join(' · ') });
      chime('big');
      buzz([30, 40, 60]);
    } else if (downs.length && !readinessFraming) {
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
  const holidayWeek = isHolidayWeek(today, config);
  // A runner with a gym or treadmill where they spend the holiday gets the gym cards, not the home ones.
  const holiday = holidayWeek && !prefs.gymAtHome;
  const done = [...d.form.done, ...pendingDone.filter((p) => p.date > d.form!.asOf)];
  const sug = suggest({ athlete: planAthlete, maturity, sport, today, done, readiness, bodyweightOnly: prefs.bodyweight, holiday, form: view.state, weeklyTarget: config.winter.minDaysPerWeek, weeklyCap: config.winter.weeklyCap, kneeCare: prefs.kneeCare });
  const { level } = trainingLevel(planAthlete, maturity);
  const savePrefs = (p: Partial<typeof prefs>) => setPrefsRaw(JSON.stringify({ ...prefs, ...p }));
  const weekDays = sug.doneThisWeek;
  const steps = [!!readiness, weekDays >= 1, weekDays >= 2];
  const lowest = QUALITIES.reduce((lo, q) => (view.state[q] < view.state[lo] ? q : lo), QUALITIES[0]);
  const levelFor = (tier: 1 | 2 | 3): Level => (tier === 3 ? 4 : tier === 1 ? 1 : (Math.min(3, Math.max(2, level)) as 2 | 3));
  const young = yearNum(a.yearGroup) <= 9;
  const season = done.filter((x) => x.date >= config.winter.season.start);
  const checks = readJson<CheckResult[]>(checksRaw, []);
  const crafts = trailCraft(season, { ...events, balanceChecks: balanceChecksApart(checks) });
  const earned = crafts.filter((c) => c.earned).length;
  const nextCraft = crafts.find((c) => !c.earned);
  const chapter = derived.teamKm != null ? chapterAt(derived.teamKm, config.winter.route) : undefined;

  if (playing) {
    return (
      <PlayMode
        workout={playing.workout}
        code={`${playing.workout.card}${playing.tier}`}
        level={levelFor(playing.tier)}
        bodyweight={prefs.bodyweight || holiday}
        easy={sug.easy}
        chapter={chapter?.chapter}
        parentCheck={holidayWeek && young}
        onExit={() => setPlaying(null)}
        onLog={(r) => {
          if (!r.partial) bump('playFinished');
          if (!r.partial && r.partner) bump('playPartner');
          setLogging({ workout: playing.workout, tier: playing.tier, play: r });
          setPlaying(null);
        }}
      />
    );
  }
  if (reading) {
    return (
      <WorkoutView
        workout={reading.workout}
        code={`${reading.workout.card}${reading.tier}`}
        level={levelFor(reading.tier)}
        bodyweight={prefs.bodyweight || holiday}
        easy={sug.easy}
        onClose={() => setReading(null)}
        onDone={() => {
          setLogging({ workout: reading.workout, tier: reading.tier });
          setReading(null);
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
      if (log.file) bump('fileUploads');
      setLogging(null);
      setRunTab(false);
      chime('moment');
      buzz([20, 30, 40]);
      const km = derived.teamKm != null && config.winter.kmPerSession ? ` The squad’s tasuki moves on ${config.winter.kmPerSession} km.` : '';
      setMoment({ kind: 'up', text: (gain.length ? `Logged! This session adds ${gain.map((s) => `${s.stat} +${s.keep - s.skip}`).join(', ')} to your spring readiness.` : 'Logged! Your spring readiness is holding.') + km });
      if (log.hurt) toast('Thanks for saying. Rest it, and the coach will check in. Sharp or pinpoint bone pain: no running or jumping until you have spoken to the coach.', 'ok');
      return true;
    } catch (e) {
      toast(`Not sent: ${e instanceof Error ? e.message : String(e)}`, 'err');
      return false;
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
            {holidayWeek ? (prefs.gymAtHome ? 'Holiday week: gym cards, home cards and runs all count.' : 'Holiday week: home cards and runs count.') : 'Two sessions on different days this week keep your Winter Shield on.'}{' '}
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

      <DispatchPill />

      <HolidayCoach season={config.winter.season} today={today} young={young} />

      {!readiness && sug.rest == null && (
        <Panel title="Quick check-in (3 taps)">
          <ReadinessForm
            onSave={(r) => {
              setReadyRaw(JSON.stringify(r));
              if (!r.sleptWell || r.soreness >= 4) {
                bump('honestCheckins');
                toast('Thanks for being honest: that is how good runners train. Today’s card is the easier version.', 'ok');
              }
            }}
          />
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
            <div className="tr-start">
              <button className="btn btn-accent btn-lg" onClick={() => setPlaying({ workout: sug.workout!, tier: sug.tier })} data-testid="start-workout">
                ▶ Start guided session
              </button>
              <button className="btn" onClick={() => setReading({ workout: sug.workout!, tier: sug.tier })} data-testid="read-workout">
                See the whole card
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
            {[...sug.alternatives, ...WORKOUTS.filter((w) => w.card === 'H' && !sug.alternatives.some((x) => x.id === w.id)).map((w) => (prefs.kneeCare ? kneeSafe(w) : w))].map((w) => (
              <button key={w.id} className="btn" onClick={() => setPlaying({ workout: w, tier: w.tiers.includes(sug.tier) ? sug.tier : w.tiers[0] })}>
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
          {holidayWeek && (
            <label className="check">
              <input type="checkbox" checked={prefs.gymAtHome} onChange={(e) => savePrefs({ gymAtHome: e.target.checked })} data-testid="gym-at-home" /> I have a gym or treadmill this holiday
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={prefs.kneeCare} onChange={(e) => savePrefs({ kneeCare: e.target.checked })} data-testid="knee-care" /> Knee care: no jumps or running
          </label>
        </div>
        {prefs.kneeCare && (
          <ul className="small muted" data-testid="knee-care-rules">
            {KNEE_CARE_RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}
      </Panel>

      {logging ? (
        <Panel title={logging.run ? (logging.file ? 'Log this run' : 'Log a run outside') : `Log: ${logging.workout?.card ?? ''}${logging.tier ?? ''} ${logging.workout?.title ?? ''}`}>
          {logging.file && (
            <p className="small" style={{ marginTop: 0 }}>
              From your {logging.file.summary.format.toUpperCase()} file: {logging.file.km} km in {logging.file.minutes} min{logging.file.climbM ? `, ⛰ ${logging.file.climbM} m climbed` : ''}, {formatShortDate(logging.file.date)}. Only these numbers are sent, never your route.
            </p>
          )}
          <LogForm
            today={today}
            minutes={logging.play?.minutes ?? logging.file?.minutes ?? logging.workout?.minutes ?? 25}
            date={logging.file?.date}
            km={logging.file?.km}
            effort={logging.play?.effort}
            hurt={logging.play ? logging.play.hurt : undefined}
            run={!!logging.run}
            fixed={!!logging.file}
            onCancel={() => setLogging(null)}
            onSend={async (f) => {
              const sent = await submit({
                athleteId: a.id,
                date: f.date,
                kind: logging.run ? 'run' : 'gym',
                card: logging.run ? 'R' : logging.workout!.card,
                ...(logging.run ? {} : { workout: logging.workout!.id, tier: logging.tier }),
                minutes: f.minutes,
                effort: f.effort,
                hurt: f.hurt,
                ...(f.km ? { km: f.km } : {}),
                ...(logging.file?.climbM ? { climbM: logging.file.climbM } : {}),
                ...(logging.file ? { file: logging.file.summary.format } : {}),
                ...((prefs.bodyweight || holiday) && !logging.run ? { bodyweight: true } : {}),
                sport,
                by: 'pupil',
              });
              if (sent && (f.feel || f.note?.trim()))
                feedback
                  .send({ kind: 'workout', athleteId: a.id, card: logging.run ? 'R' : `${logging.workout!.card}${logging.tier ?? ''}`, ...(logging.run ? {} : { workout: logging.workout!.id }), ...(f.feel ? { feel: f.feel } : {}), hurt: f.hurt, note: f.note })
                  .catch(() => toast('Your session is logged; the note did not send.', 'err'));
            }}
          />
        </Panel>
      ) : (
        <Panel title="Log a run">
          <div className="tr-runtabs">
            <button className={`btn ${runTab ? 'btn-primary' : ''}`} onClick={() => setRunTab(!runTab)} data-testid="run-tab-file">
              ⌚ From my watch or phone
            </button>
            <Link className="btn" to="/log">
              📷 Treadmill photo
            </Link>
            <button className="btn" onClick={() => setLogging({ run: true })}>
              ✍ Type it in
            </button>
          </div>
          {runTab ? (
            <RunUpload today={today} onPick={(r) => setLogging({ run: true, file: r })} />
          ) : (
            <p className="small muted" style={{ margin: 0 }}>
              Holiday runs count. Apple Watch, Garmin, Coros, Strava or your phone: upload the file and the distance, time and climb fill themselves in.
            </p>
          )}
        </Panel>
      )}

      {chapter && (
        <Panel title="The squad’s Winter Ekiden">
          <div className="chap">
            <SpiritPortrait id={chapter.chapter.spirit} size={64} />
            <div>
              <strong>
                Leg {chapter.chapter.leg}: {chapter.chapter.title}
              </strong>
              <div className="small muted">
                {chapter.chapter.from} → {chapter.chapter.to} · the squad has carried the tasuki {derived.teamKm!.toFixed(1)} km
              </div>
              <div className="chap-bar" aria-label={`${chapter.kmIntoLeg} of ${chapter.legKm} km into this leg`}>
                <div style={{ width: `${Math.min(100, (100 * chapter.kmIntoLeg) / Math.max(0.1, chapter.legKm))}%` }} />
              </div>
              <details className="small">
                <summary>The story of this leg</summary>
                <p>{chapter.chapter.text}</p>
              </details>
            </div>
          </div>
        </Panel>
      )}

      <Panel title={readinessFraming ? 'Spring Trail Readiness' : 'Your Winter Form'}>
        <p className="small muted" style={{ marginTop: 0 }}>
          {readinessFraming
            ? 'How ready each stat is for the spring trails, estimated from sports-science research (it is not a test). Your card ratings never change from this; the spring time trial is the real test.'
            : 'An estimate from sports-science research on how fitness fades and holds (it is not a test). Your card ratings do not change: this shows what you are keeping. The spring time trial is the real test.'}
        </p>
        {view.stats.map((s) => (
          <StatRow key={s.stat} s={s} readiness={readinessFraming} />
        ))}
        {view.stats.some((s) => s.now < s.rating) && (
          <p className="small">
            {readinessFraming ? 'Biggest boost available: ' : 'Slipping most: '}
            <strong>{QUALITY_LABEL[lowest]}</strong>
            {readinessFraming ? '. ' : ` (${Math.round(view.state[lowest] * 100)}% of your autumn level). `}
            {['achilles', 'strength', 'power', 'patellar'].includes(lowest) ? 'An Armour or Ski Fix card tops it up.' : 'An Engine card or a run tops it up.'}
          </p>
        )}
        {d.form.tendonAlert && <p className="small tw-caution">Your legs are strong from skiing but your Achilles has had no running load: do your calf raises and pogos so spring running feels good.</p>}
        {d.form.anchoredOn && (d.form.anchorGain ?? 0) > 0 && (
          <p className="small">🚀 Your treadmill test on {formatShortDate(d.form.anchoredOn)} was faster than the model expected: speed reset to {Math.round((1 + d.form.anchorGain!) * 100)}%.</p>
        )}
        {readinessFraming ? (
          <p className="small muted">Two short sessions a week carry almost all of your autumn fitness into the spring (research: 94–100%).</p>
        ) : (
          <details className="small">
            <summary>If you stopped now, by the spring</summary>
            <p>{view.stats.map((s) => `${STAT_NAME[s.stat]} ${s.rating} → about ${s.spring}`).join(' · ')}. Two short sessions a week keep almost all of it (research: 94–100%).</p>
          </details>
        )}
      </Panel>

      <Panel title={`Trail Craft · ${earned} of ${crafts.length}`}>
        {nextCraft && (
          <p className="small" style={{ marginTop: 0 }}>
            Next: <strong>{nextCraft.name}</strong>: {nextCraft.how}
            {nextCraft.progress ? ` (${nextCraft.progress})` : ''}
          </p>
        )}
        <div className="craft" data-testid="trail-craft">
          {crafts.map((c) => (
            <div key={c.id} className={`craft-item ${c.earned ? 'earned' : 'locked'}`} title={c.how}>
              <SpiritPortrait id={c.spirit} size={48} className="craft-icon" dim={!c.earned} />
              <strong>{c.name}</strong>
              <span className="tiny muted">{c.earned ? 'Unlocked' : (c.progress ?? 'Locked')}</span>
            </div>
          ))}
        </div>
        <p className="tiny muted">Skills, not prizes: each one unlocks by doing something good for a runner. Only you see them.</p>
      </Panel>

      <Panel title="Skill checks (2 minutes each)">
        <SkillChecks storeKey={`tasuki.checks.${me}`} today={today} />
      </Panel>

      {pending.length > 0 && (
        <Panel title="Waiting for the coach">
          {pending.map((p) => (
            <PendingRow
              key={p.id}
              log={p}
              onAnswer={async (ans) => {
                await send?.answer(p.id, ans);
                setPending(await send!.mine());
              }}
            />
          ))}
        </Panel>
      )}

      <FieldTestBox athleteId={a.id} />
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
        <button className={`btn btn-sm ${sleptWell === true ? 'btn-primary' : ''}`} onClick={() => setSlept(true)}>
          Yes
        </button>{' '}
        <button className={`btn btn-sm ${sleptWell === false ? 'btn-primary' : ''}`} onClick={() => setSlept(false)}>
          No
        </button>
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

function LogForm(props: { today: string; minutes: number; date?: string; km?: number; effort?: number; hurt?: boolean; run: boolean; fixed?: boolean; onSend: (f: { date: string; minutes: number; effort: number; hurt: boolean; km?: number; feel?: Feel; note?: string }) => void; onCancel: () => void }) {
  const { today, run, fixed, onSend, onCancel } = props;
  const [date, setDate] = useState(props.date ?? today);
  const [mins, setMins] = useState(String(props.minutes));
  const [effort, setEffort] = useState<number | null>(props.effort ?? null);
  const [hurt, setHurt] = useState<boolean | null>(props.hurt ?? null);
  const [km, setKm] = useState(props.km ? String(props.km) : '');
  const [feel, setFeel] = useState<Feel | null>(null);
  const [note, setNote] = useState('');
  const faces = ['0 rest', '1–2 very easy', '3–4 easy', '5–6 somewhat hard', '7–8 hard', '9–10 flat out'];
  const values = [0, 2, 4, 6, 8, 10];
  return (
    <div className="tr-log">
      {!fixed && (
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
      )}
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
        <button className={`btn btn-sm ${hurt === false ? 'btn-primary' : ''}`} onClick={() => setHurt(false)}>
          No
        </button>
        <button className={`btn btn-sm ${hurt === true ? 'btn-primary' : ''}`} onClick={() => setHurt(true)}>
          Yes
        </button>
      </div>
      {hurt && <p className="small tw-caution">Rest it and tell a parent or the member of staff. The coach will check in. Pinpoint bone pain, or pain below the kneecap or at the back of the heel above 2/10: no running or jumping until you have spoken to the coach.</p>}
      <FeelPicker feel={feel} onFeel={setFeel} note={note} onNote={setNote} />
      <div className="row">
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-accent" disabled={effort == null || hurt == null || !(Number(mins) > 0)} onClick={() => onSend({ date, minutes: Math.round(Number(mins)), effort: effort!, hurt: !!hurt, ...(Number(km) > 0 ? { km: Number(km) } : {}), ...(feel ? { feel } : {}), ...(note.trim() ? { note } : {}) })} data-testid="send-log">
          Send
        </button>
      </div>
    </div>
  );
}

function PendingRow({ log, onAnswer }: { log: TrainLog; onAnswer: (a: TrainAnswer) => Promise<void> }) {
  const w = log.workout ? WORKOUTS.find((x) => x.id === log.workout) : undefined;
  return (
    <div className="tr-pending">
      <div>
        {formatShortDate(log.date)} · {log.card === 'R' ? `Run outside${log.km ? `, ${log.km} km` : ''}` : `${log.card}${log.tier ?? ''} ${w?.title ?? ''}`} · {log.minutes} min <span className="muted tiny">(waiting)</span>
      </div>
      {log.query && (
        <div className="small">
          <strong>Coach asks:</strong> {questionText(log.query)}
          {log.answer ? (
            <div className="muted">You answered: {TRAIN_ANSWERS[log.answer]}</div>
          ) : (
            <div className="tc-pick">
              {(Object.keys(TRAIN_ANSWERS) as TrainAnswer[]).map((k) => (
                <button key={k} className="btn btn-sm" onClick={() => onAnswer(k)}>
                  {TRAIN_ANSWERS[k]}
                </button>
              ))}
            </div>
          )}
          <div className="tiny muted">Anything else? Tell the coach in person or at training.</div>
        </div>
      )}
    </div>
  );
}
