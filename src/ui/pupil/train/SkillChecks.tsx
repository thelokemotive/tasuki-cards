// Skill checks: four two-minute tests that show progress with no body measurements at all (no weight, no
// body shape). Balance, ankle range, calf endurance and spring rhythm, from the research pack's youth norms.
// Results stay on this phone; they are the pupil's own, shown as tiers and as "better than last time", never
// compared with anyone else.
import { useEffect, useMemo, useRef, useState } from 'react';
import { chime, buzz } from '../juice';
import { daysBetween, formatShortDate } from '../../../engine/dates';

export type CheckKind = 'balance' | 'ankle' | 'calf' | 'spring';

export interface CheckResult {
  date: string;
  kind: CheckKind;
  left?: number;
  right?: number;
  pass?: boolean;
}

const INFO: Record<CheckKind, { name: string; spirit: string; how: string; unit: string }> = {
  balance: { name: 'Red Panda balance', spirit: '🐾', how: 'Barefoot, hands on hips, lift one foot near (not touching) the other ankle, close your eyes. Time stops when you open your eyes, touch down or move your hands. Best of 3 each leg; 45 s is the top.', unit: 's' },
  ankle: { name: 'Knee to wall', spirit: '🦶', how: 'Face a wall, one foot forward. Keeping the heel flat, bend the knee to touch the wall. Slide the foot back until you only just touch. Measure big toe to wall.', unit: 'cm' },
  calf: { name: 'Calf raise beat', spirit: '🐦', how: 'One leg, straight knee, fingertips on the wall. Up on the high chime, down on the low one (30 a minute), as high as you can. Count until you fall behind the beat or your knee bends.', unit: 'reps' },
  spring: { name: 'Hot-floor springs', spirit: '🔥', how: 'Pogo on both feet to the beat for 20 s, then 10 crisp hops on each leg. Quiet landings, heels off the floor, same height both sides, no pain.', unit: '' },
};

/** Tiers, not scores: wide bands because a single try wobbles (balance ±10 s, ankle ±1.5 cm, calf ±3 reps). */
export function tierOf(kind: CheckKind, v: number): string {
  if (kind === 'balance') return v >= 20 ? 'Steady as a red panda (20 s+)' : v >= 10 ? 'Finding it (10–20 s)' : 'Starting out (under 10 s)';
  if (kind === 'ankle') return v >= 10 ? 'Free ankles (10 cm+)' : v >= 4 ? 'Getting there (4–9 cm)' : 'Tight: do your ankle rocks';
  if (kind === 'calf') return v >= 25 ? 'Spring-ready (25+)' : v >= 15 ? 'Building (15–24)' : 'Starting out (under 15)';
  return '';
}

/** The minimum detectable change: smaller differences are noise, so they are not called progress. */
const MDC: Record<CheckKind, number> = { balance: 5, ankle: 1.5, calf: 3, spring: 0 };

function Metronome({ bpm, twoTone }: { bpm: number; twoTone?: boolean }) {
  const [on, setOn] = useState(false);
  const n = useRef(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => {
      n.current++;
      chime(twoTone && n.current % 2 === 0 ? 'tap' : 'step');
    }, 60000 / bpm);
    return () => clearInterval(t);
  }, [on, bpm, twoTone]);
  return (
    <button className={`btn ${on ? 'btn-accent' : ''}`} onClick={() => setOn((x) => !x)}>
      {on ? '■ Stop the beat' : `▶ Beat (${bpm} a minute)`}
    </button>
  );
}

function BalanceTimer({ onResult }: { onResult: (s: number) => void }) {
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (start == null) return;
    const t = setInterval(() => {
      const s = (Date.now() - start) / 1000;
      setNow(s);
      if (Math.floor(s) === 10 || Math.floor(s) === 20) chime('tap');
      if (s >= 45) {
        setStart(null);
        chime('big');
        onResult(45);
      }
    }, 100);
    return () => clearInterval(t);
  }, [start, onResult]);
  return start == null ? (
    <button
      className="btn btn-primary"
      onClick={() => {
        chime('step');
        buzz(40);
        setStart(Date.now());
        setNow(0);
      }}
    >
      Start (eyes closed on the chime)
    </button>
  ) : (
    <button
      className="btn btn-accent btn-lg"
      onClick={() => {
        setStart(null);
        onResult(Math.round(now * 10) / 10);
      }}
    >
      Stop · {now.toFixed(1)} s
    </button>
  );
}

function Check({ kind, history, onSave }: { kind: CheckKind; history: CheckResult[]; onSave: (r: Omit<CheckResult, 'date' | 'kind'>) => void }) {
  const info = INFO[kind];
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [qual, setQual] = useState<boolean[]>([false, false, false, false]);
  const mine = history.filter((h) => h.kind === kind);
  const last = mine.at(-1);
  const prev = mine.at(-2);
  const worst = (r?: CheckResult) => (r ? Math.min(r.left ?? Infinity, r.right ?? Infinity) : 0);
  const gain = last && prev ? worst(last) - worst(prev) : 0;
  return (
    <details className="sc-check">
      <summary>
        <span aria-hidden="true">{info.spirit}</span> <strong>{info.name}</strong>
        {last && <span className="tiny muted"> · last {formatShortDate(last.date)}{kind !== 'spring' ? `: ${tierOf(kind, worst(last))}` : last.pass ? ': passed' : ''}</span>}
      </summary>
      <p className="small">{info.how}</p>
      {kind === 'balance' && (
        <div className="row">
          <span className="small">Left:</span> <BalanceTimer onResult={(s) => setLeft((x) => String(Math.max(Number(x) || 0, s)))} /> <strong>{left && `${left} s`}</strong>
          <span className="small">Right:</span> <BalanceTimer onResult={(s) => setRight((x) => String(Math.max(Number(x) || 0, s)))} /> <strong>{right && `${right} s`}</strong>
        </div>
      )}
      {kind === 'calf' && <Metronome bpm={60} twoTone />}
      {kind === 'spring' && <Metronome bpm={120} />}
      {kind !== 'spring' && kind !== 'balance' && (
        <div className="row">
          <label className="small">
            Left {info.unit} <input className="input" inputMode="decimal" style={{ width: 80 }} value={left} onChange={(e) => setLeft(e.target.value)} />
          </label>
          <label className="small">
            Right {info.unit} <input className="input" inputMode="decimal" style={{ width: 80 }} value={right} onChange={(e) => setRight(e.target.value)} />
          </label>
        </div>
      )}
      {kind === 'spring' && (
        <div className="sc-qual">
          {['Quiet landings', 'Heels never touched', 'Same height both sides', 'No pain (0/10)'].map((q, i) => (
            <label key={q} className="check small">
              <input type="checkbox" checked={qual[i]} onChange={(e) => setQual((x) => x.map((v, j) => (j === i ? e.target.checked : v)))} /> {q}
            </label>
          ))}
        </div>
      )}
      <button
        className="btn btn-sm btn-accent"
        disabled={kind === 'spring' ? false : !(Number(left) >= 0 && Number(right) >= 0 && left !== '' && right !== '')}
        onClick={() => {
          onSave(kind === 'spring' ? { pass: qual.every(Boolean) } : { left: Number(left), right: Number(right) });
          setLeft('');
          setRight('');
          setQual([false, false, false, false]);
        }}
      >
        Save to this phone
      </button>
      {last && kind !== 'spring' && (
        <p className="small">
          Last: left {last.left} · right {last.right} {info.unit}
          {prev && gain >= MDC[kind] ? <strong> · ↑ {Math.round(gain * 10) / 10} {info.unit} since {formatShortDate(prev.date)}: real progress!</strong> : prev ? <span className="muted"> · about the same as {formatShortDate(prev.date)} (small changes are just day-to-day wobble)</span> : null}
          {last.left != null && last.right != null && Math.abs(last.left - last.right) >= (kind === 'ankle' ? 1.5 : kind === 'calf' ? 4 : 99) && <span className="tw-caution"> One side is behind: start each set on that side.</span>}
        </p>
      )}
    </details>
  );
}

export function SkillChecks({ storeKey, today }: { storeKey: string; today: string }) {
  const [raw, setRaw] = useState(() => {
    try {
      return localStorage.getItem(storeKey) ?? '[]';
    } catch {
      return '[]';
    }
  });
  const history = useMemo<CheckResult[]>(() => {
    try {
      return JSON.parse(raw) as CheckResult[];
    } catch {
      return [];
    }
  }, [raw]);
  const save = (kind: CheckKind) => (r: Omit<CheckResult, 'date' | 'kind'>) => {
    const next = JSON.stringify([...history.filter((h) => !(h.kind === kind && h.date === today)), { ...r, date: today, kind }]);
    try {
      localStorage.setItem(storeKey, next);
    } catch {
      /* private mode */
    }
    setRaw(next);
    chime('moment');
  };
  return (
    <div className="sc">
      <p className="small muted" style={{ marginTop: 0 }}>
        Two minutes each, after your warm-up. Try them in week 1, then every few weeks: balance and ankles improve within weeks, tendons take about two months. Saved on this phone only.
      </p>
      {(Object.keys(INFO) as CheckKind[]).map((k) => (
        <Check key={k} kind={k} history={history} onSave={save(k)} />
      ))}
    </div>
  );
}

/** Balance checks done at least a week apart (for Trail Craft). */
export function balanceChecksApart(history: CheckResult[]): number {
  const dates = history.filter((h) => h.kind === 'balance').map((h) => h.date).sort();
  let n = 0;
  let last: string | undefined;
  for (const d of dates) {
    if (!last || daysBetween(last, d) >= 7) {
      n++;
      last = d;
    }
  }
  return n;
}
