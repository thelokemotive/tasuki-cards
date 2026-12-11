// Guided Play Mode: a workout card compiled into a list of steps the phone (or the gym-wall screen) can run —
// timed holds, sets you finish with a tap, rests with a countdown, treadmill segments with the incline and
// speed to set, and tempo (3-1-3) for the slow tendon exercises. Pure, from the same library the laminated
// cards print, so the card on the wall and the timer on the phone never disagree.
import { exercise, itemText, WARM_UP, WIND_DOWN, type Level, type Workout, type WorkoutItem } from './library';

export type StepPhase = 'warm' | 'work' | 'rest' | 'tread' | 'cool';

export interface PlayStep {
  key: string;
  phase: StepPhase;
  block: string;
  /** Exercise name, "Rest", or the treadmill segment ("Brisk walk"). */
  title: string;
  ex?: string;
  /** The prescription or the segment's description. */
  detail?: string;
  /** A countdown; undefined means "tap Done when you have finished the set". */
  seconds?: number;
  set?: number;
  sets?: number;
  round?: number;
  rounds?: number;
  side?: 'left' | 'right';
  /** Seconds into the working position, held there, and back (3-1-3 calf raises: rise 3, hold 1, lower 3). */
  tempo?: [number, number, number];
  /** A beat to keep (pogo rhythm), per minute. */
  bpm?: number;
  /** Treadmill: what to set. */
  incline?: string;
  speed?: string;
  /** Partner mode: whose turn. */
  who?: 'you' | 'partner';
  /** Rest steps: what comes next. */
  next?: string;
  /** For the time estimate. */
  estSeconds: number;
}

/** Rest between sets by level (youth guidance: 1–2 min; plyometrics get full rest). */
export const REST: Record<Level, number> = { 1: 60, 2: 75, 3: 90, 4: 90 };
const PLYO = new Set(['pogo', 'snap-down', 'skater']);
/** Tempo for the slow, tendon-friendly exercises: [into position, hold, back] (matches the drawn loops). */
const TEMPO: Partial<Record<string, [number, number, number]>> = {
  'calf-straight': [3, 1, 3],
  'calf-bent': [3, 1, 3],
  tibialis: [2, 1, 2],
  'step-down': [3, 0, 1],
  'split-squat': [3, 1, 1],
  squat: [3, 0, 1],
  nordic: [4, 0, 1],
  'leg-curl': [1, 1, 3],
};

/** The level's pick from a range: "2–3" → 2 at L1–L2, 3 at L3–L4. */
export function pickRange(lo: number, hi: number | undefined, level: Level): number {
  return hi == null ? lo : level >= 3 ? hi : lo;
}

const minutesOf = (s: string): number | undefined => {
  const m = /^(\d+)?(½)?\s*min/.exec(s.trim());
  if (!m) return undefined;
  return (m[1] ? Number(m[1]) : 0) + (m[2] ? 0.5 : 0);
};

function setsOf(text: string, level: Level): number {
  const m = /(\d+)(?:\s*–\s*(\d+))?\s*×/.exec(text);
  return m ? pickRange(Number(m[1]), m[2] ? Number(m[2]) : undefined, level) : 2;
}

/** A timed hold ("2 × 30 s each side") → seconds per set. */
function holdOf(text: string, level: Level): number | undefined {
  const m = /×\s*(\d+)(?:\s*–\s*(\d+))?\s*s\b/.exec(text);
  return m ? pickRange(Number(m[1]), m[2] ? Number(m[2]) : undefined, level) : undefined;
}

const eachSide = (text: string) => /each (side|leg|arm)/.test(text);

interface Seg {
  seconds: number;
  desc: string;
}

function segOf(s: string): Seg | undefined {
  const m = /^(\d+(?:\.\d+)?)(?:\s*–\s*\d+)?\s*(min|s)\b\s*(.*)$/.exec(s.trim());
  if (!m) return undefined;
  return { seconds: Math.round(Number(m[1]) * (m[2] === 'min' ? 60 : 1)), desc: m[3].trim() };
}

/** "4 min walk at 1% (4.5–5.5 km/h) · 5 × [2 min … + 1 min …] · 3 min walk" → timed segments. */
export function treadmillSegments(text: string, easy = false): { title: string; seconds: number; incline?: string; speed?: string; detail: string; main: boolean }[] | undefined {
  const body = text.replace(/^[^:\d]*:\s*/, '');
  const parts = body.split(/\s*(?:·|→)\s*(?=\d+(?:\.\d+)?(?:\s*–\s*\d+)?\s*(?:min|s)\b|\d+\s*×)/).filter(Boolean);
  const out: { title: string; seconds: number; incline?: string; speed?: string; detail: string; main: boolean }[] = [];
  const describe = (seg: Seg, main: boolean) => {
    const incline = /(\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?)\s*%/.exec(seg.desc)?.[1];
    const speed = /(\d+(?:\.\d+)?(?:\s*–\s*\d+(?:\.\d+)?)?)\s*km\/h/.exec(seg.desc)?.[1] ?? /\((\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?)\)/.exec(seg.desc)?.[1] ?? /,\s*(\d+(?:\.\d+)?)\s*$/.exec(seg.desc)?.[1];
    const title = seg.desc.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s*at\s+\d.*$/, '').replace(/,.*$/, '').trim() || 'Run';
    out.push({ title: title[0].toUpperCase() + title.slice(1), seconds: seg.seconds, ...(incline ? { incline: `${incline}%` } : {}), ...(speed ? { speed: `${speed} km/h` } : {}), detail: seg.desc, main });
  };
  for (const part of parts) {
    const rep = /^(\d+)\s*×\s*\[(.*)\]\s*$/.exec(part);
    if (rep) {
      const n = Math.max(1, Number(rep[1]) - (easy ? 1 : 0));
      const segs = rep[2].split(/\s*\+\s*(?=\d)/).map(segOf);
      if (segs.some((s) => !s)) return undefined;
      for (let i = 0; i < n; i++) segs.forEach((s) => describe(s!, true));
      continue;
    }
    const reps = /^(\d+)\s*×\s*(\d+(?:\.\d+)?)\s*(min|s)\b\s*(.*)$/.exec(part);
    if (reps) {
      const n = Math.max(1, Number(reps[1]) - (easy ? 1 : 0));
      const rest = /(\d+)\s*(min|s)\s+(?:easy|walk|jog)[^,]*between/.exec(reps[4]);
      const restSec = rest ? Number(rest[1]) * (rest[2] === 'min' ? 60 : 1) : 60;
      const desc = reps[4].replace(/,?\s*\d+\s*(min|s)\s+(easy|walk|jog)[^,]*between/, '');
      for (let i = 0; i < n; i++) {
        describe({ seconds: Number(reps[2]) * (reps[3] === 'min' ? 60 : 1), desc }, true);
        if (i < n - 1) out.push({ title: 'Recover', seconds: restSec, detail: /jog down|walk down/.test(desc) ? 'Walk or jog back down' : 'Easy', main: false });
      }
      continue;
    }
    const seg = segOf(part);
    if (!seg) return undefined;
    describe(seg, false);
  }
  return out.length ? out : undefined;
}

/** Rounds named in a block title: "Main pair (2–3 rounds)". */
function roundsOf(title: string, level: Level): number | undefined {
  const m = /\((\d+)(?:\s*–\s*(\d+))?\s*rounds?\)/.exec(title);
  return m ? pickRange(Number(m[1]), m[2] ? Number(m[2]) : undefined, level) : undefined;
}

export interface CompileOptions {
  level: Level;
  bodyweight: boolean;
  /** One round (or set) less in every block; one interval less on the treadmill. */
  easy: boolean;
  /** You-Go-I-Go: a partner does each set while you rest (their set is your rest). */
  partner?: { level: Level };
  /** Leave out the warm-up and wind-down (e.g. the wall screen runs them for the room). */
  bare?: boolean;
}

/** A workout as Play Mode steps. */
export function compileSession(w: Workout, o: CompileOptions): PlayStep[] {
  const steps: PlayStep[] = [];
  let k = 0;
  const push = (s: Omit<PlayStep, 'key'>) => steps.push({ ...s, key: `s${k++}` });
  const rest = (block: string, seconds: number, next: string) => {
    if (o.partner) return; // the partner's turn is the rest
    push({ phase: 'rest', block, title: 'Rest', seconds, next, estSeconds: seconds });
  };

  if (!o.bare) {
    (w.warmUp ?? WARM_UP.steps).forEach((s, i) => {
      const sec = Math.round((minutesOf(s) ?? 1.5) * 60);
      push({ phase: 'warm', block: 'Warm-up', title: ['Raise', 'Activate and mobilise', 'Potentiate'][i] ?? 'Warm-up', detail: s.replace(/^[\d½]+\s*min:\s*/, ''), seconds: sec, estSeconds: sec, ex: i === 0 ? 'treadmill' : i === 1 ? 'bridge' : w.warmUp ? 'wall-sit' : 'pogo' });
    });
  }

  const workStep = (block: string, it: WorkoutItem, extra: Partial<PlayStep>, level: Level, who?: 'you' | 'partner') => {
    const t = itemText(it, level, o.bodyweight);
    const src = it.text ?? exercise(it.ex).rx[level - 1];
    const hold = holdOf(src, level);
    const tempo = TEMPO[it.ex];
    const base = { phase: 'work' as const, block, title: t.name, ex: it.ex, detail: t.rx, ...(tempo && !hold ? { tempo } : {}), ...(PLYO.has(it.ex) && it.ex === 'pogo' ? { bpm: 120 } : {}), ...(who ? { who } : {}), ...extra };
    if (hold) {
      if (eachSide(src)) {
        push({ ...base, side: 'left', seconds: hold, estSeconds: hold });
        push({ ...base, side: 'right', seconds: hold, estSeconds: hold });
      } else push({ ...base, seconds: hold, estSeconds: hold });
    } else push({ ...base, estSeconds: eachSide(src) ? 60 : 40 });
  };
  const turn = (block: string, it: WorkoutItem, extra: Partial<PlayStep>) => {
    workStep(block, it, extra, o.level, o.partner ? 'you' : undefined);
    if (o.partner) workStep(block, it, extra, o.partner.level, 'partner');
  };

  for (const b of w.blocks) {
    const items = o.bodyweight ? (b.bodyweight ?? b.gym) : b.gym;
    if (b.minutes === 0) continue; // optional extras (the holiday run is logged as a run)
    const tread = items.length === 1 && items[0].ex === 'treadmill' && items[0].text ? treadmillSegments(items[0].text, o.easy) : undefined;
    if (tread) {
      tread.forEach((s) => push({ phase: 'tread', block: b.title, title: s.title, ex: 'treadmill', detail: s.detail, seconds: s.seconds, ...(s.incline ? { incline: s.incline } : {}), ...(s.speed ? { speed: s.speed } : {}), estSeconds: s.seconds }));
      continue;
    }
    const plyo = items.every((it) => PLYO.has(it.ex));
    const restSec = plyo ? 60 : REST[o.level];
    const rounds = roundsOf(b.title, o.level);
    if (rounds) {
      const n = Math.max(1, rounds - (o.easy ? 1 : 0));
      for (let r = 1; r <= n; r++) {
        items.forEach((it, i) => {
          turn(b.title, it, { round: r, rounds: n });
          const last = i === items.length - 1;
          if (!last) rest(b.title, 20, itemText(items[i + 1], o.level, o.bodyweight).name);
          else if (r < n) rest(b.title, restSec, `Round ${r + 1}: ${itemText(items[0], o.level, o.bodyweight).name}`);
        });
      }
    } else {
      items.forEach((it, i) => {
        const src = it.text ?? exercise(it.ex).rx[o.level - 1];
        const n = Math.max(1, setsOf(src, o.level) - (o.easy ? 1 : 0));
        for (let s = 1; s <= n; s++) {
          turn(b.title, it, { set: s, sets: n });
          if (s < n) rest(b.title, restSec, `${itemText(it, o.level, o.bodyweight).name}, set ${s + 1}`);
        }
        if (i < items.length - 1) rest(b.title, 30, itemText(items[i + 1], o.level, o.bodyweight).name);
      });
    }
    // Between blocks: a short reset.
    if (b !== w.blocks.at(-1)) {
      const nextBlock = w.blocks[w.blocks.indexOf(b) + 1];
      if (nextBlock.minutes > 0) rest(b.title, 45, nextBlock.title);
    }
  }

  if (!o.bare) push({ phase: 'cool', block: 'Wind-down', title: 'Wind-down', detail: WIND_DOWN.steps.slice(0, 2).join(' '), seconds: 120, estSeconds: 120, ex: 'stand' });
  return steps;
}

/** Estimated minutes for a compiled session. */
export const sessionMinutes = (steps: PlayStep[]) => Math.round(steps.reduce((s, x) => s + x.estSeconds, 0) / 60);
