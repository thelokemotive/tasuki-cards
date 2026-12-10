// ARM score review (Dec 2026): how the squad's ARM scores spread, and how they would spread under other rules, so a
// recalibration can be checked on the real squad before and after. Pure; used by Settings → Scoring → ARM.
import type { Config } from './config';
import type { Derived } from './derive';
import { computeAthleteRatings } from './stats';

export interface ArmScoreBand {
  /** '40–49' */
  label: string;
  from: number;
  to: number;
  count: number;
}

export interface ArmScoreSpread {
  bands: ArmScoreBand[];
  /** Pupils with ARM unlocked. */
  scored: number;
  median?: number;
  top?: number;
  /** ARM 80 or more. */
  over80: number;
  /** ARM 99. */
  at99: number;
}

const BANDS: [number, number][] = [
  [40, 49],
  [50, 59],
  [60, 69],
  [70, 79],
  [80, 89],
  [90, 98],
  [99, 99],
];

/** Counts of ARM scores in 10-point bands (99 on its own), with the median, the top score, 80+ and 99. */
export function armScoreSpread(values: number[]): ArmScoreSpread {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  const mid = v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : undefined;
  return {
    bands: BANDS.map(([from, to]) => ({ label: from === to ? String(from) : `${from}–${to}`, from, to, count: v.filter((x) => x >= from && x <= to).length })),
    scored: v.length,
    median: mid,
    top: v.length ? v[v.length - 1] : undefined,
    over80: v.filter((x) => x >= 80).length,
    at99: v.filter((x) => x >= 99).length,
  };
}

/** The ARM of each active pupil (staff left out) under `config`: today's tests, re-rated with those rules. */
export function pupilArmScores(derived: Derived, config: Config): number[] {
  const out: number[] = [];
  for (const a of derived.athletes.values()) {
    if (!a.athlete.active || a.athlete.yearGroup === 'Staff') continue;
    const r = config === derived.config ? a.ratings : computeAthleteRatings({ athlete: a.athlete, perfs: a.perfs, lookup: derived.lookup, config, asOf: derived.asOf, streakActiveOrFrozen: false });
    const arm = r.stats.ARM;
    const v = arm.current ?? arm.value;
    if (!arm.locked && v != null) out.push(v);
  }
  return out;
}
