// Winter Form: a science-based estimate of how each running quality holds or fades over the White Season, and
// what that means for each card stat. Pure.
//
// Model: the lagged, floor-bounded daily exponential from the research pack ("Detraining, Minimum Effective
// Maintenance, and Retraining in Adolescent Trail Runners", Dec 2026; after Mujika & Padilla 2000, Coyle 1984/85,
// Bosquet 2013, Kubo 2010/2012, Spiering 2021, Zheng 2022, Faigenbaum 1996, Meylan 2014):
//   once a quality has had no effective stimulus for L days,  S(t+1) = Seq + (S(t) − Seq)·exp(−k·m)
// where Seq is the level it settles at under the current regime: the floor with no training, the ski or
// snowboard level with snow sports only, or S_MED with the minimum effective dose (2–3 short, intense sessions
// a week). Below Seq and training, it recovers with the retraining time constant τ. S = 1.00 is the runner's
// autumn level; a treadmill test can re-anchor it (even above 1.00: "faster than the model thought").
//
// This is an estimate with wide uncertainty (the report gives ranges); the app says so, and the spring time
// trial is the real test. It never changes a card rating: it is shown beside it as "Winter Form".
import type { ISODate } from '../../types';
import { addDays, dayNumber, fromDayNumber } from '../dates';

export type Quality = 'vo2' | 'lt' | 're' | 'strength' | 'power' | 'achilles' | 'patellar' | 'speed';
export const QUALITIES: Quality[] = ['vo2', 'lt', 're', 'strength', 'power', 'achilles', 'patellar', 'speed'];

export const QUALITY_LABEL: Record<Quality, string> = {
  vo2: 'Aerobic engine (VO2max)',
  lt: 'Threshold (holding a hard pace)',
  re: 'Running economy',
  strength: 'Leg strength',
  power: 'Springs (reactive power)',
  achilles: 'Achilles stiffness',
  patellar: 'Knee tendon',
  speed: '3–5 km race speed',
};

export interface QualityParams {
  /** Days of lag before decay starts. */
  lag: number;
  /** Equilibrium with no training at all. */
  floor: number;
  /** Decay constant (per day) of the trainable reserve. */
  k: number;
  /** Equilibrium with weekend skiing / snowboarding only. */
  ski: number;
  board: number;
  /** Equilibrium with the minimum effective dose. */
  med: number;
  /** Retraining time constant (days). */
  tau: number;
  /** Effective sessions in 7 days for the minimum effective dose. */
  need: number;
  /** Least effort (0–10) for a session to count, when effort is known. */
  minEffort: number;
}

/**
 * Post-PHV point estimates from the report's implementable model (ranges there). τ for VO2max, strength and the
 * Achilles are the report's (18, 16, 55 d); the others are assumptions from its retraining section (patellar
 * ~6 weeks after unloading, Boesen 2013), marked in DECISIONS.md.
 */
export const PARAMS: Record<Quality, QualityParams> = {
  vo2: { lag: 3, floor: 0.84, k: 0.032, ski: 0.9, board: 0.87, med: 0.985, tau: 18, need: 2, minEffort: 5 },
  lt: { lag: 3, floor: 0.76, k: 0.036, ski: 0.83, board: 0.8, med: 0.97, tau: 18, need: 2, minEffort: 6 },
  re: { lag: 14, floor: 0.88, k: 0.018, ski: 0.9, board: 0.89, med: 0.99, tau: 28, need: 2, minEffort: 0 },
  strength: { lag: 18, floor: 0.82, k: 0.018, ski: 0.9, board: 0.92, med: 1.0, tau: 16, need: 1, minEffort: 0 },
  power: { lag: 7, floor: 0.85, k: 0.026, ski: 0.88, board: 0.89, med: 0.98, tau: 20, need: 1, minEffort: 0 },
  achilles: { lag: 5, floor: 0.7, k: 0.065, ski: 0.72, board: 0.78, med: 0.975, tau: 55, need: 2, minEffort: 0 },
  patellar: { lag: 7, floor: 0.75, k: 0.035, ski: 0.92, board: 0.88, med: 0.98, tau: 42, need: 2, minEffort: 0 },
  speed: { lag: 5, floor: 0.84, k: 0.028, ski: 0.89, board: 0.87, med: 0.985, tau: 21, need: 2, minEffort: 6 },
};

export type Maturity = 'pre' | 'circa' | 'post';
export type Sport = 'ski' | 'snowboard' | 'none';

/** Parameters for one runner: youth (<20) VO2max/LT decay ×1.25; pre-PHV strength/power ×1.5, lag 10 d, floor 0.72, 2×/week. */
export function paramsFor(q: Quality, maturity: Maturity, sport: Sport = 'none'): QualityParams & { m: number } {
  const p = PARAMS[q];
  // With weekend skiing or snowboarding as background activity, one hard session every 7–10 days holds VO2max
  // (Rønnestad 2014); threshold still needs two.
  if (q === 'vo2') return { ...p, need: sport === 'none' ? p.need : 1, m: 1.25 };
  if (q === 'lt') return { ...p, m: 1.25 };
  if ((q === 'strength' || q === 'power') && maturity === 'pre') return { ...p, lag: 10, floor: 0.72, ski: Math.min(p.ski, 0.85), board: Math.min(p.board, 0.85), need: 2, m: 1.5 };
  return { ...p, m: 1 };
}

/**
 * Maturity from year group and sex when nothing better is known: peak height velocity is about 11.5–12 in girls
 * and 13.5–14 in boys (report: Mirwald offsets ±1 yr). Girls Y7 pre, Y8 circa, Y9+ post; boys Y7–8 pre, Y9–10
 * circa, Y11+ post. Staff: post.
 */
export function maturityOf(yearGroup: string, sex: 'M' | 'F'): Maturity {
  const y = Number(/^Y(\d+)$/.exec(yearGroup)?.[1] ?? 99);
  if (sex === 'F') return y <= 7 ? 'pre' : y === 8 ? 'circa' : 'post';
  return y <= 8 ? 'pre' : y <= 10 ? 'circa' : 'post';
}

/** One session as a stimulus: which qualities it trains, and how hard it felt (0–10) if known. */
export interface Stimulus {
  date: ISODate;
  qualities: Quality[];
  effort?: number;
}

/** A measurement that resets a quality (e.g. a treadmill time trial faster than expected). */
export interface Anchor {
  date: ISODate;
  qualities: Quality[];
  value: number;
}

export type FormState = Record<Quality, number>;

export const fullForm = (): FormState => Object.fromEntries(QUALITIES.map((q) => [q, 1])) as FormState;

/** Whether a session counts for a quality (intensity matters for the aerobic qualities: Hickson 1985). */
export function counts(s: Stimulus, q: Quality, p: QualityParams): boolean {
  return s.qualities.includes(q) && (s.effort == null || s.effort >= p.minEffort);
}

export interface FormDay {
  date: ISODate;
  state: FormState;
}

export interface SimInput {
  start: ISODate;
  end: ISODate;
  stimuli: Stimulus[];
  anchors?: Anchor[];
  sport: Sport;
  maturity: Maturity;
  initial?: FormState;
}

/** Simulate day by day from `start` (state = initial, default 1.00) to `end` inclusive. */
export function simulateForm(input: SimInput): FormDay[] {
  const { sport, maturity } = input;
  let state: FormState = { ...(input.initial ?? fullForm()) };
  const days: FormDay[] = [];
  const s0 = dayNumber(input.start);
  const s1 = dayNumber(input.end);
  const byDay = new Map<number, Stimulus[]>();
  for (const s of input.stimuli) byDay.set(dayNumber(s.date), [...(byDay.get(dayNumber(s.date)) ?? []), s]);
  const anchorsBy = new Map<number, Anchor[]>();
  for (const a of input.anchors ?? []) anchorsBy.set(dayNumber(a.date), [...(anchorsBy.get(dayNumber(a.date)) ?? []), a]);
  // The runner was training until the season started, so the lag counts from the day before it.
  const last: Partial<Record<Quality, number>> = Object.fromEntries(QUALITIES.map((q) => [q, s0 - 1]));
  // Stimuli before the start still count towards "last stimulus" and the trailing week.
  for (const s of input.stimuli) {
    const d = dayNumber(s.date);
    if (d >= s0) continue;
    for (const q of QUALITIES) if (counts(s, q, paramsFor(q, maturity, sport)) && d > last[q]!) last[q] = d;
  }
  for (let d = s0; d <= s1; d++) {
    const next = { ...state };
    for (const q of QUALITIES) {
      const p = paramsFor(q, maturity, sport);
      let n = 0;
      for (let x = d - 6; x <= d; x++) for (const s of byDay.get(x) ?? []) if (counts(s, q, p)) n++;
      // The lag runs from the last day the minimum effective dose was met: one session a week does not hold a
      // quality that needs two (pre-PHV strength: Faigenbaum 2009).
      if (n >= p.need) last[q] = d;
      const base = sport === 'ski' ? p.ski : sport === 'snowboard' ? p.board : p.floor;
      const eq = n >= p.need ? p.med : n > 0 ? (base + p.med) / 2 : base;
      const since = last[q] == null ? Infinity : d - last[q]!;
      const s = state[q];
      if (s < eq && n > 0) next[q] = s + (eq - s) * (1 - Math.exp(-1 / p.tau));
      else if (s > eq && since > p.lag) next[q] = eq + (s - eq) * Math.exp(-p.k * p.m);
      for (const a of anchorsBy.get(d) ?? []) if (a.qualities.includes(q)) next[q] = a.value;
    }
    state = next;
    days.push({ date: fromDayNumber(d), state });
  }
  return days;
}

/** Card stat → the qualities behind it. */
export const STAT_QUALITIES: Record<string, Quality[]> = {
  RACE: ['speed', 're'],
  SPD: ['speed', 're', 'power'],
  END: ['vo2', 'lt'],
  CLB: ['vo2', 'strength', 'achilles'],
  DSC: ['patellar', 'strength'],
  NAV: ['speed'],
  ARM: ['achilles', 'strength', 'power'],
};

export function statFactor(state: FormState, stat: string): number {
  const qs = STAT_QUALITIES[stat] ?? ['speed'];
  return qs.reduce((a, q) => a + state[q], 0) / qs.length;
}

/**
 * The Winter Form value of a stat: the card rating scaled by the fitness kept. Ratings are age-graded speed
 * (a run 5% slower scores ~5% lower), so a quality at 95% of its autumn level shows as ~95% of the rating.
 */
export function formStat(rating: number, state: FormState, stat: string): number {
  return Math.max(40, Math.min(99, Math.round(rating * statFactor(state, stat))));
}

/** The weekly routine the forecast assumes when a runner "keeps it up": the plan's two sessions a week. */
export function routine(from: ISODate, days: number, week: Stimulus[][]): Stimulus[] {
  const out: Stimulus[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i + 1);
    const slot = week[i % 7] ?? [];
    for (const s of slot) out.push({ ...s, date: day });
  }
  return out;
}

/** Spring tendon trap: strength far ahead of the Achilles (report: alert when the gap exceeds 0.15). */
export function tendonGap(state: FormState): number {
  return state.strength - state.achilles;
}
