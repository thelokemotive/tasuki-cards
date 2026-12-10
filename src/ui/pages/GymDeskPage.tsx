// Gym desk: the member of staff on duty (or a coach) credits a session to the runners who did it, in a few taps.
// Pick the runners, the card they did (the laminated card's code), how hard it felt, and anything that hurt.
// Coaches save straight away; gym staff send it to the coach's device, which saves it.
import { useMemo, useState } from 'react';
import { Field, PageHeader, Panel } from '../components/common';
import { useData } from '../data/DataContext';
import { useAccount } from '../cloud/account';
import { useToast } from '../components/Toast';
import { Link } from '../router';
import { displayName, fullName } from '../../engine/display';
import { normaliseName } from '../../engine/names';
import { inWinterProgramme } from '../../engine/white';
import { WORKOUTS } from '../../engine/winterCoach/library';
import { trainLogPerformance, type NewTrainLog, type TrainLog } from '../../engine/winterCoach/logs';
import { formatLongDate } from '../../engine/dates';

export function GymDeskPage() {
  const { snapshot, config, today, commit } = useData();
  const account = useAccount();
  const toast = useToast();
  const staff = !!account?.viewer && !!account?.gymStaff;
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [workoutId, setWorkoutId] = useState(WORKOUTS[0].id);
  const [tier, setTier] = useState<1 | 2 | 3>(2);
  const [effort, setEffort] = useState(6);
  const [minutes, setMinutes] = useState(String(WORKOUTS[0].minutes));
  const [hurt, setHurt] = useState(false);
  const [bodyweight, setBodyweight] = useState(false);
  const [date, setDate] = useState(today);
  const [sending, setSending] = useState(false);
  const w = WORKOUTS.find((x) => x.id === workoutId) ?? WORKOUTS[0];
  const name = (id: string) => {
    const a = snapshot.athletes.find((x) => x.id === id);
    return a ? (staff ? displayName(a) : fullName(a)) : id;
  };
  const roster = useMemo(() => snapshot.athletes.filter((a) => a.active && inWinterProgramme(a)).sort((a, b) => (staff ? displayName(a) : fullName(a)).localeCompare(staff ? displayName(b) : fullName(b))), [snapshot.athletes, staff]);
  const shown = q.trim() ? roster.filter((a) => normaliseName(`${a.preferredName} ${a.familyName} ${a.givenName} ${displayName(a)}`).includes(normaliseName(q))) : roster;

  if (account?.viewer && !account.gymStaff) {
    return (
      <Panel>
        <p>The gym desk is for the member of staff on duty. Ask the head coach to add you to the gym staff list.</p>
      </Panel>
    );
  }

  const chooseWorkout = (id: string) => {
    const next = WORKOUTS.find((x) => x.id === id)!;
    setWorkoutId(id);
    setMinutes(String(next.minutes));
    if (!next.tiers.includes(tier)) setTier(next.tiers[0]);
  };

  const credit = async () => {
    const mins = Math.round(Number(minutes));
    if (!(mins >= 1 && mins <= 240) || !picked.size) return;
    setSending(true);
    try {
      const base: Omit<NewTrainLog, 'athleteId'> = { date, kind: 'gym', workout: w.id, card: w.card, tier, minutes: mins, effort, hurt, ...(bodyweight ? { bodyweight: true } : {}), by: 'staff' };
      if (staff && account?.train) {
        await account.train.submit([...picked].map((athleteId) => ({ ...base, athleteId })));
      } else {
        const now = new Date().toISOString();
        const perfs = [...picked].map((athleteId) => {
          const log: TrainLog = { ...base, athleteId, id: `desk-${date}-${athleteId}-${w.id}`, uid: 'coach' };
          const p = trainLogPerformance(log, config, now);
          return { ...p, source: 'coach' as const, gym: { ...p.gym!, loggedBy: 'coach' as const }, rawInput: p.rawInput.replace('Gym desk', 'Coach (gym desk)') };
        });
        await commit({ put: { performances: perfs } });
      }
      toast(`Credited ${w.card}${tier} ${w.title} to ${picked.size} runner${picked.size === 1 ? '' : 's'}${hurt ? ' (marked “!”: the coach will see it)' : ''}.`, 'ok');
      setPicked(new Set());
      setHurt(false);
    } catch (e) {
      toast(`Not sent: ${e instanceof Error ? e.message : String(e)}`, 'err');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="stack">
      <PageHeader title="Gym desk" subtitle={`Credit a session to the runners who did it. ${formatLongDate(date)}. One session per runner per day counts.`} actions={<Link className="btn" to="/wall">🖥 Gym wall screen</Link>} />
      <Panel title="1 · Who did it">
        <input className="input" placeholder="Type a name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a runner" />
        <div className="desk-roster">
          {shown.map((a) => (
            <label key={a.id} className={`desk-runner${picked.has(a.id) ? ' on' : ''}`}>
              <input
                type="checkbox"
                checked={picked.has(a.id)}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(a.id);
                  else next.delete(a.id);
                  setPicked(next);
                }}
              />
              {staff ? displayName(a) : fullName(a)} <span className="muted tiny">{a.yearGroup}</span>
            </label>
          ))}
        </div>
        {picked.size > 0 && <p className="small">Picked: {[...picked].map(name).join(', ')}</p>}
      </Panel>
      <Panel title="2 · What they did (the code on the laminated card)">
        <div className="desk-cards">
          {WORKOUTS.map((x) => (
            <button key={x.id} className={`btn ${x.id === workoutId ? 'btn-primary' : ''}`} onClick={() => chooseWorkout(x.id)}>
              <strong>{x.card}</strong> {x.title}
            </button>
          ))}
        </div>
        <div className="grid-3" style={{ marginTop: 10 }}>
          <Field label="Tier">
            <select className="select" value={tier} onChange={(e) => setTier(Number(e.target.value) as 1 | 2 | 3)}>
              {w.tiers.map((t) => (
                <option key={t} value={t}>
                  {t} · {config.winter.tierNames[t - 1]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Minutes">
            <input className="input" type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </Field>
          <Field label="Date">
            <input className="input" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={`How hard did it feel? ${effort}/10`}>
            <input type="range" min={0} max={10} value={effort} onChange={(e) => setEffort(Number(e.target.value))} />
          </Field>
          <label className="check">
            <input type="checkbox" checked={bodyweight} onChange={(e) => setBodyweight(e.target.checked)} /> Bodyweight only
          </label>
          <label className="check">
            <input type="checkbox" checked={hurt} onChange={(e) => setHurt(e.target.checked)} /> Something hurt (“!”): the coach will check in
          </label>
        </div>
        <div className="row-between" style={{ marginTop: 12 }}>
          <span className="small muted">Credit runners one card at a time. If a runner did a different card, credit them separately.</span>
          <button className="btn btn-accent btn-lg" disabled={!picked.size || sending} onClick={credit} data-testid="desk-credit">
            Credit {picked.size || ''} runner{picked.size === 1 ? '' : 's'}
          </button>
        </div>
      </Panel>
    </div>
  );
}
