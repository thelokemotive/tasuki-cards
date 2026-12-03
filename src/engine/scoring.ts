// Scoring of single performances (spec 3.5–3.7 and the per-performance parts of 3.9).
// Pure functions: every constant comes from config, and "today" is always the asOf parameter.
// Raw performances are never modified; a PerfScore is derived and reproducible from inputs + config.
import type { Athlete, ISODate, Sex } from '../types';
import type { Config } from './config';
import { BLEEP_PERCENTILES } from './config';
import type { PerfScore, RatingKey, StatScore } from './types';
import { climbSplit, clbWorking, endWorking } from './endurance';
import { ageOnDate } from './age';
import { armTestDetail, type ArmDomain } from './arm';
import { addDays, isISODate, monthsBetween } from './dates';
import { isOfficialRace, type PerfContext } from './perf';
import { isAgeGradeProvisional, standardTime } from './standards';

/**
 * Reference distance (km) of the fixed-benchmark age adjustment, Std(age, sex, 5) / Std(25, sex, 5)
 * (spec 3.6). Config has no key for it yet; a later config version may add `age.fixedReferenceKm`.
 */
export const FIXED_REFERENCE_KM_DEFAULT = 5;

/**
 * NAV efficiency that maps to the minimum score (spec 3.9: 40 + 59 × (eff − 0.5) / 0.5, so eff 0.5 → 40
 * and eff 1.0 → 99). Config has no key for it yet; a later config version may add `nav.effAtMin`.
 */
export const NAV_EFF_AT_MIN_DEFAULT = 0.5;

/** Why a performance is listed but not scored. Shown in the Career Vault and used for lock messages. */
export const UNSCORED = {
  deleted: 'deleted',
  unverified: 'unverified',
  future: 'after the as-of date',
  noTime: 'no time',
  noDistance: 'no distance',
  noLaps: 'no laps',
  noCourse: 'no course set (descents are scored against a course benchmark)',
  benchmark: "set this course's benchmark in Settings",
  notClean: 'not a clean run',
  noRefPace: 'no reference pace yet (run the Circuit or any race first)',
  noRoute: 'no route distance',
  noArm: 'no ARM measurements',
  noDate: 'no valid date',
  gym: 'gym session (White Season: streaks and the team board only, never a rating)',
  noAge: "age or sex unknown (check the athlete's year group, date of birth and sex)",
  badNavErrors: 'nav errors must be a whole number of 0 or more',
  unknownKind: 'unknown result kind',
  treadmill: 'treadmill session: counts for the streak and the km club; END needs a run of at least the long-run distance',
} as const;

/** A usable measurement: a finite number above zero (rejects NaN, Infinity and blanks). */
function positive(x: number | undefined): x is number {
  return x != null && Number.isFinite(x) && x > 0;
}

/** Round, ignoring floating-point noise (76.49999999999999 → 77, as the exact 76.5 would). */
export function roundScore(x: number): number {
  return Math.round(Number(x.toFixed(6)));
}

/** clamp(round(x), runScore.min, runScore.max): every 40–99 number goes through here. */
export function clampScore(x: number, config: Config): number {
  const { min, max } = config.runScore;
  return Math.min(max, Math.max(min, roundScore(x)));
}

/** RunScore = clamp(round(99 × AG% / anchorAG), 40, 99) (spec 3.5). AG 0.80 → 99; AG 0.60 → 74. */
export function runScoreFromAG(ag: number, config: Config): number {
  return clampScore((config.runScore.max * ag) / config.runScore.anchorAG, config);
}

function fixedReferenceKm(config: Config): number {
  const km = (config.age as Config['age'] & { fixedReferenceKm?: number }).fixedReferenceKm;
  return km != null && km > 0 ? km : FIXED_REFERENCE_KM_DEFAULT;
}

function navEffAtMin(config: Config): number {
  const e = (config.nav as Config['nav'] & { effAtMin?: number }).effAtMin;
  return e != null && e < 1 ? e : NAV_EFF_AT_MIN_DEFAULT;
}

/** ageAdj = Std(age, sex, 5) / Std(fixedReferenceAge, sex, 5): ≥ 1 for juniors and older staff (spec 3.6). */
export function fixedAgeAdjustment(age: number, sex: Sex, config: Config): number {
  const km = fixedReferenceKm(config);
  return standardTime(age, sex, km, config) / standardTime(config.age.fixedReferenceAge, sex, km, config);
}

/** Fixed-benchmark score = clamp(round(99 × (t99Open(sex) × ageAdj) / timeSec), 40, 99) (spec 3.6). */
export function fixedBenchmarkScore(timeSec: number, age: number, sex: Sex, t99OpenSec: number, config: Config): number {
  return clampScore((config.runScore.max * t99OpenSec * fixedAgeAdjustment(age, sex, config)) / timeSec, config);
}

export interface Freshness {
  /** clamp(Score − penalty); undefined once expired. */
  fresh?: number;
  penalty: number;
  /** Whole calendar months from the performance date to asOf. */
  monthsOld: number;
  /** monthsOld > expireMonths: excluded from current ratings, kept in the Career Vault. */
  expired: boolean;
}

/**
 * Freshness, "the Ronaldo rule" (spec 3.7). monthsOld ≤ grace: no penalty; then
 * (monthsOld − grace) × decayPointsPerMonth; monthsOld > expireMonths: expired.
 * Defaults: 3 months → −0; 12 months → −6; 30 months → expired.
 */
export function freshness(score: number, perfDate: ISODate, asOf: ISODate, config: Config, pausedDays = 0): Freshness {
  const { decayGraceMonths, decayPointsPerMonth, expireMonths } = config.freshness;
  const monthsOld = agedMonths(perfDate, asOf, pausedDays);
  const penalty = Math.max(0, monthsOld - decayGraceMonths) * decayPointsPerMonth;
  const expired = monthsOld > expireMonths;
  return { fresh: expired ? undefined : clampScore(score - penalty, config), penalty, monthsOld, expired };
}

/**
 * Months a result has aged by `asOf`, leaving out `pausedDays` (White Season freshness pause, spec §4:
 * monthsOld = (asOf − date − pausedDays) in months). Whole calendar months, as everywhere else in freshness
 * (DECISIONS: Scoring), counted to the as-of date moved back by the paused days. With no paused days this is
 * exactly monthsBetween(date, asOf).
 */
export function agedMonths(perfDate: ISODate, asOf: ISODate, pausedDays = 0): number {
  return monthsBetween(perfDate, pausedDays > 0 ? addDays(asOf, -pausedDays) : asOf);
}

/** The spec's continuous form, (asOf − date − pausedDays) / 30.4375, for display and tests. */
export function agedMonthsExact(perfDate: ISODate, asOf: ISODate, pausedDays = 0): number {
  const days = Math.max(0, (Date.parse(asOf) - Date.parse(perfDate)) / 86_400_000 - pausedDays);
  return days / 30.4375;
}

/** Bleep table row (laps at P5…P95) for floor(age), clamped to the table's ages (under 11 → 11, 18+ → 18). */
export function bleepRow(sex: Sex, age: number, config: Config): number[] {
  const { bleepMinAge, bleepMaxAge, bleepTable } = config.end;
  const a = Math.min(bleepMaxAge, Math.max(bleepMinAge, Math.floor(age + 1e-9)));
  const table = bleepTable[sex];
  if (table[a]) return table[a];
  // A hand-edited table with a missing age: use the nearest age below, else the youngest.
  const keys = Object.keys(table).map(Number).sort((p, q) => p - q);
  const below = keys.filter((k) => k <= a);
  return table[below.length ? below[below.length - 1] : keys[0]];
}

/**
 * Percentile (0–95) for bleep laps: linear between the table's percentile points, from 0 laps = P0 up
 * to L_P95. At or above L_P95 this returns 95 (the rating handles the range above P95).
 * Boys 13 (… P70 56, P80 64 …): 60 laps → 70 + (60 − 56) / (64 − 56) × 10 = P75.
 */
export function bleepPercentile(laps: number, sex: Sex, age: number, config: Config): number {
  if (!(laps > 0)) return 0;
  const row = bleepRow(sex, age, config);
  const pts: [number, number][] = [[0, 0], ...row.map((l, i): [number, number] => [l, BLEEP_PERCENTILES[i] ?? BLEEP_PERCENTILES[BLEEP_PERCENTILES.length - 1]])];
  let i = 0;
  pts.forEach(([l], k) => {
    if (laps >= l) i = k;
  });
  if (i === pts.length - 1) return pts[i][1];
  const [x0, p0] = pts[i];
  const [x1, p1] = pts[i + 1];
  return p0 + ((laps - x0) / (x1 - x0)) * (p1 - p0);
}

/**
 * Bleep rating (spec 3.9): clamp(round(40 + 0.59 × P), 40, 96) up to L_P95; above it, linear from 96 at
 * L_P95 to 99 at 1.20 × L_P95, capped at 99.
 */
export function bleepRating(laps: number, sex: Sex, age: number, config: Config): number {
  const e = config.end;
  const row = bleepRow(sex, age, config);
  const l95 = row[row.length - 1];
  if (!(laps > l95)) {
    const p = bleepPercentile(laps, sex, age, config);
    return Math.min(e.bleepCapAtP95, Math.max(e.bleepBase, roundScore(e.bleepBase + e.bleepSlope * p)));
  }
  const span = (e.bleepTopMultiplier - 1) * l95;
  if (!(span > 0)) return e.bleepTopScore;
  const r = e.bleepCapAtP95 + ((e.bleepTopScore - e.bleepCapAtP95) * (laps - l95)) / span;
  return Math.min(e.bleepTopScore, roundScore(r));
}

/** ARM levels run 1–5 in each of the three domains (spec 3.9). */
const ARM_MIN_LEVEL = 1;
const ARM_MAX_LEVEL = 5;

/** True when every domain has reached at least level 1 (a measurement below L1 is level 0: no level yet). */
export function armComplete(levels: Partial<Record<ArmDomain, number>>): levels is Record<ArmDomain, number> {
  return [levels.ankle, levels.calf, levels.control].every((l) => l != null && l >= ARM_MIN_LEVEL);
}

/**
 * ARM from three plate levels. 'linear' (spec 3.9, before Dec 2026): round(40 + (sumOfLevels − 3) × 59 / 12), with
 * 40 and 59 taken from the 40–99 scale in config (runScore.min, runScore.max − runScore.min); the same numbers as
 * armScore() in arm.ts. 'kilian' (Dec 2026): 40 + 59 × ((E − 1) ÷ 4)^curve, E from armEffectiveLevel. Call only
 * once every domain has a level (armComplete): all L1 → 40, all L5 → 99 on either scale.
 */
export function armScoreClamped(levels: Record<ArmDomain, number>, config: Config): number {
  const { min, max } = config.runScore;
  if (config.arm.scale === 'kilian') return clampScore(min + (max - min) * armKilianShare(levels, config), config);
  const domains = 3;
  const sum = levels.ankle + levels.calf + levels.control;
  const span = domains * (ARM_MAX_LEVEL - ARM_MIN_LEVEL);
  return clampScore(min + ((sum - domains * ARM_MIN_LEVEL) * (max - min)) / span, config);
}

/**
 * The Kilian scale's effective level E (1–5): the plates averaged with config.arm.kilian.weights (ankle, calf,
 * control) and the weakest plate counted weakestWeight more times. Calf and control are capacity (strength
 * and stamina, where more keeps helping); ankle range is enough once it is normal, so it counts once.
 */
export function armEffectiveLevel(levels: Record<ArmDomain, number>, config: Config): number {
  const k = config.arm.kilian;
  const [wa, wc, wt] = k.weights;
  const clampL = (l: number) => Math.min(ARM_MAX_LEVEL, Math.max(ARM_MIN_LEVEL, l));
  const a = clampL(levels.ankle);
  const c = clampL(levels.calf);
  const t = clampL(levels.control);
  const total = wa + wc + wt + k.weakestWeight;
  if (!(total > 0)) return (a + c + t) / 3;
  return (wa * a + wc * c + wt * t + k.weakestWeight * Math.min(a, c, t)) / total;
}

/** Share of the 40–99 range on the Kilian scale: ((E − 1) ÷ 4)^curve. All L1 → 0, all L5 → 1. */
export function armKilianShare(levels: Record<ArmDomain, number>, config: Config): number {
  const e = armEffectiveLevel(levels, config);
  const curve = config.arm.kilian.curve > 0 ? config.arm.kilian.curve : 1;
  return Math.pow((e - ARM_MIN_LEVEL) / (ARM_MAX_LEVEL - ARM_MIN_LEVEL), curve);
}

/** NAV efficiency: predicted = routeKmEff × refPace × allowance; eff = predicted / (timeSec + penalty × errors). */
export function navEfficiency(routeKmEff: number, refPaceSecPerKm: number, timeSec: number, navErrors: number, config: Config): { predictedSec: number; eff: number } {
  const predictedSec = routeKmEff * refPaceSecPerKm * config.nav.allowance;
  return { predictedSec, eff: predictedSec / (timeSec + config.nav.penaltySecPerError * navErrors) };
}

/** NAV = clamp(round(40 + 59 × (eff − 0.5) / 0.5), 40, 99); navErrors ≥ maxErrors → 40 (spec 3.9). */
export function navScoreFromEfficiency(eff: number, navErrors: number, config: Config): number {
  const { min, max } = config.runScore;
  if (navErrors >= config.nav.maxErrors) return min;
  const e0 = navEffAtMin(config);
  return clampScore(min + ((max - min) * (eff - e0)) / (1 - e0), config);
}

/** Climb (m) per km of raw distance, when both are known. */
export function climbPerKm(ctx: PerfContext): number | undefined {
  return ctx.distanceKm != null && ctx.distanceKm > 0 && Number.isFinite(ctx.climbM) ? ctx.climbM / ctx.distanceKm : undefined;
}

/** A race, relay leg or parkrun short enough to count as a speed run (go-live plan 1). */
export function isShortRace(ctx: PerfContext, config: Config): boolean {
  const k = ctx.perf.kind;
  return config.spd.allowRaces && (k === 'race' || k === 'relay_leg' || k === 'parkrun') && ctx.dEff != null && ctx.dEff <= config.spd.raceMaxKmEff + 1e-9;
}

/**
 * A race, relay leg, parkrun or long run that counts as a climb (go-live plan 1): at least clb.raceMinClimbM of
 * climb at clb.raceMinClimbPerKm per km; or (Dec 2026) a big mountain race, at least clb.bigClimb.minClimbM at
 * clb.bigClimb.minPerKm per km; or a GPX recording with enough timed climbing to score the climbs on their own.
 */
export function isHillRun(ctx: PerfContext, config: Config): boolean {
  const k = ctx.perf.kind;
  const c = config.clb;
  if (!c.allowRaces || !(k === 'race' || k === 'relay_leg' || k === 'parkrun' || k === 'long_run')) return false;
  const perKm = climbPerKm(ctx);
  const steep = ctx.climbM >= c.raceMinClimbM - 1e-9 && perKm != null && perKm >= c.raceMinClimbPerKm - 1e-9;
  const big = c.bigClimb.enabled && ctx.climbM >= c.bigClimb.minClimbM - 1e-9 && perKm != null && perKm >= c.bigClimb.minPerKm - 1e-9;
  return steep || big || climbSplit(ctx, config) != null;
}

/** The score a performance gives a stat before freshness (END and CLB may have their own; see PerfScore.byStat). */
export function scoreFor(ps: PerfScore, key: RatingKey): number | undefined {
  return key === 'END' || key === 'CLB' ? (ps.byStat?.[key]?.score ?? ps.score) : ps.score;
}

/** The score a performance gives a stat today, after freshness (undefined once expired or unscored). */
export function freshFor(ps: PerfScore, key: RatingKey): number | undefined {
  if (key === 'END' || key === 'CLB') {
    const own = ps.byStat?.[key];
    if (own) return own.fresh;
  }
  return ps.fresh;
}

/**
 * The ratings a performance belongs to, judged by its kind and where it was run.
 * race / relay_leg / parkrun → RACE, + SPD when D_eff ≤ spd.raceMaxKmEff, + END when D_eff ≥
 * end.longRunMinKmEff, + CLB when climb ≥ clb.raceMinClimbM and ≥ clb.raceMinClimbPerKm per km;
 * long_run → END when long enough, + CLB on the same hill rule; treadmill → END when long enough
 * (treadmill.feedsEnd); circuit → SPD; climb → CLB;
 * descent → DSC; nav → NAV; bleep → END; arm → ARM.
 */
export function perfFeeds(ctx: PerfContext, config: Config): RatingKey[] {
  const longEnough = config.end.allowLongRuns && ctx.dEff != null && ctx.dEff >= config.end.longRunMinKmEff - 1e-9;
  const out: RatingKey[] = [];
  switch (ctx.perf.kind) {
    case 'race':
    case 'relay_leg':
    case 'parkrun':
      // RACE is races and relay legs at official events. A parkrun is a run, not a race (it has its own
      // count and badges), and an unofficial event (a training relay, a stopwatch time trial) is not a race
      // either: both still feed SPD, END, CLB and the 5K prediction.
      if (ctx.perf.kind !== 'parkrun' && isOfficialRace(ctx.event)) out.push('RACE');
      if (isShortRace(ctx, config)) out.push('SPD');
      if (longEnough) out.push('END');
      if (isHillRun(ctx, config)) out.push('CLB');
      return out;
    case 'long_run':
      if (longEnough) out.push('END');
      if (isHillRun(ctx, config)) out.push('CLB');
      return out;
    case 'treadmill':
      // A long treadmill run is endurance evidence; incline is never a hill (it does not feed CLB).
      return config.treadmill.feedsEnd && longEnough ? ['END'] : [];
    case 'circuit':
      return ['SPD'];
    case 'climb':
      return ['CLB'];
    case 'descent':
      return ['DSC'];
    case 'nav':
      return ['NAV'];
    case 'bleep':
      return ['END'];
    case 'arm':
      return ['ARM'];
    default:
      // A kind this version does not know (e.g. from a newer backup) feeds nothing.
      return [];
  }
}

/**
 * Whole-school hill race (the Green Long Ducker) with a place and no time: a climb (CLB) score from where the
 * runner finished in their race, 80 for first in the school down to 40 for last (60 mid-field). Capped below
 * Icon level so a good timed climb always counts for more; a timed result on the same day replaces it.
 */
export const PLACE_CLB = { top: 80, bottom: 40, minField: 5 };
const WHOLE_SCHOOL_HILL = /green\s*long\s*ducker|\bgld\b/i;

export function placeClimbScore(place: number, fieldSize: number): number {
  const q = Math.min(1, Math.max(0, (place - 1) / Math.max(1, fieldSize - 1)));
  return Math.round(PLACE_CLB.top - (PLACE_CLB.top - PLACE_CLB.bottom) * q);
}

/**
 * Score one performance. Every performance (including deleted and unverified ones) gets a PerfScore so
 * the Career Vault can list it; only live, verified results dated on or before asOf are scored.
 * - Timed runs: RunScore from AG% = Std(age, sex, D_eff) / timeSec, or the fixed benchmark when the
 *   resolved course is in fixed mode (descents default to fixed). Freshness applies.
 * - Bleep: bleepRating (freshness applies). NAV: from refs.navRefPaceSecPerKm (freshness applies).
 * - ARM: no freshness decay (the ARM window replaces it); score only when the test gave all three domains
 *   a level (L1 or better). A domain measured below L1 still feeds ARM (it is listed) but has no level.
 * feeds lists the ratings a scored result belongs to; `fresh` (undefined once expired) says whether it
 * counts today. Broken inputs are unscored with a reason, never turned into a number: a time, route or
 * pace that is not a finite positive number, a negative or infinite lap count, a negative or fractional
 * NAV error count, a date
 * that is not a real ISO date, an unknown kind, or (for age-graded, fixed and bleep scores) an athlete
 * whose age or sex cannot be worked out.
 */
export function scorePerformance(ctx: PerfContext, athlete: Athlete, config: Config, asOf: ISODate, refs: { navRefPaceSecPerKm?: number; pausedDays?: number } = {}): PerfScore {
  const p = ctx.perf;
  const { age, estimated } = ageOnDate(athlete, p.date, config, asOf);
  const paused = refs.pausedDays ?? 0;
  const monthsOld = agedMonths(p.date, asOf, paused);
  const base: PerfScore = {
    perfId: p.id,
    athleteId: p.athleteId,
    date: p.date,
    kind: p.kind,
    feeds: [],
    penalty: 0,
    monthsOld,
    expired: monthsOld > config.freshness.expireMonths,
    dEff: ctx.dEff,
    age,
    ageEstimated: estimated,
    provisional: false,
    configVersion: config.version,
  };
  const unscored = (reason: string): PerfScore => ({ ...base, unscoredReason: reason });
  const scored = (score: number, provisional: boolean, extra: Partial<PerfScore> = {}): PerfScore => {
    const f = freshness(score, p.date, asOf, config, paused);
    return { ...base, ...extra, feeds: perfFeeds(ctx, config), score, fresh: f.fresh, penalty: f.penalty, expired: f.expired, provisional };
  };

  if (p.deleted) return unscored(UNSCORED.deleted);
  if (p.kind === 'gym_session') return unscored(UNSCORED.gym);
  if (!p.verified) return unscored(UNSCORED.unverified);
  if (!isISODate(p.date)) return unscored(UNSCORED.noDate);
  if (p.date > asOf) return unscored(UNSCORED.future);
  // Age-graded, fixed-benchmark and bleep scores all need a real age and sex: never guess them.
  const ageAndSexKnown = Number.isFinite(age) && (athlete.sex === 'M' || athlete.sex === 'F');

  switch (p.kind) {
    case 'arm': {
      const detail = armTestDetail(p.arm, config);
      const levels = detail.levels;
      if (levels.ankle == null && levels.calf == null && levels.control == null) return unscored(UNSCORED.noArm);
      const score = armComplete(levels) ? armScoreClamped(levels, config) : undefined;
      return { ...base, feeds: perfFeeds(ctx, config), score, fresh: base.expired ? undefined : score, provisional: config.arm.provisional || !!detail.interim };
    }
    case 'bleep': {
      if (p.bleepLaps == null || !Number.isFinite(p.bleepLaps) || p.bleepLaps < 0) return unscored(UNSCORED.noLaps);
      if (!ageAndSexKnown) return unscored(UNSCORED.noAge);
      return scored(bleepRating(p.bleepLaps, athlete.sex, age, config), config.end.bleepProvisional);
    }
    case 'nav': {
      if (!positive(p.timeSec)) return unscored(UNSCORED.noTime);
      const route = p.routeKmEff ?? ctx.dEff;
      if (!positive(route)) return unscored(UNSCORED.noRoute);
      const ref = refs.navRefPaceSecPerKm;
      if (!positive(ref)) return unscored(UNSCORED.noRefPace);
      // A blank error count means no errors; a negative or broken count would inflate the score.
      const errors = p.navErrors ?? 0;
      if (!Number.isInteger(errors) || errors < 0) return unscored(UNSCORED.badNavErrors);
      const { eff } = navEfficiency(route, ref, p.timeSec, errors, config);
      return scored(navScoreFromEfficiency(eff, errors, config), config.nav.provisional, { dEff: route });
    }
    case 'race':
    case 'relay_leg':
    case 'parkrun':
    case 'long_run':
    case 'treadmill':
    case 'circuit':
    case 'climb':
    case 'descent': {
      if (p.kind === 'treadmill' && perfFeeds(ctx, config).length === 0) return unscored(UNSCORED.treadmill);
      if (p.kind === 'descent' && p.cleanRun === false) return unscored(UNSCORED.notClean);
      if (!positive(p.timeSec)) {
        const hill = WHOLE_SCHOOL_HILL.test(ctx.event?.name ?? '') || WHOLE_SCHOOL_HILL.test(ctx.course?.name ?? '');
        if (hill && p.kind === 'race' && p.place != null && p.fieldSize != null && p.fieldSize >= PLACE_CLB.minField && p.place >= 1 && p.place <= p.fieldSize) {
          const score = placeClimbScore(p.place, p.fieldSize);
          const f = freshness(score, p.date, asOf, config, paused);
          return { ...base, feeds: ['CLB'], score, fresh: f.fresh, penalty: f.penalty, expired: f.expired, provisional: false, placeScore: { place: p.place, fieldSize: p.fieldSize } };
        }
        return unscored(UNSCORED.noTime);
      }
      const agProvisional = isAgeGradeProvisional(config);
      const mode = ctx.course?.benchmarkMode ?? (p.kind === 'descent' ? 'fixed' : 'age_grade');
      if (mode === 'fixed') {
        if (!ctx.course) return unscored(UNSCORED.noCourse);
        if (!ageAndSexKnown) return unscored(UNSCORED.noAge);
        const t99 = athlete.sex === 'M' ? ctx.course.t99OpenM : ctx.course.t99OpenF;
        if (!positive(t99)) return unscored(UNSCORED.benchmark);
        return scored(fixedBenchmarkScore(p.timeSec, age, athlete.sex, t99, config), agProvisional);
      }
      if (!(ctx.dEff != null && ctx.dEff > 0)) return unscored(UNSCORED.noDistance);
      if (!ageAndSexKnown) return unscored(UNSCORED.noAge);
      const std = standardTime(age, athlete.sex, ctx.dEff, config);
      const ag = std / p.timeSec;
      const out = scored(runScoreFromAG(ag, config), agProvisional, { ageGrade: ag, standardSec: std });
      // END and CLB earn their credits for length and height (src/engine/endurance.ts); RACE and SPD do not.
      const byStat: PerfScore['byStat'] = {};
      const own = (w: StatScore['working'] | undefined): StatScore | undefined => {
        if (!w) return undefined;
        const score = runScoreFromAG(w.creditedAgeGrade, config);
        return { score, fresh: out.expired ? undefined : clampScore(score - out.penalty, config), working: w };
      };
      if (out.feeds.includes('END')) {
        const e = own(endWorking(ag, ctx.dEff, age, athlete.sex, config));
        if (e) byStat.END = e;
      }
      if (out.feeds.includes('CLB')) {
        const c = own(clbWorking(ctx, ag, age, athlete.sex, config));
        if (c) byStat.CLB = c;
      }
      return byStat.END || byStat.CLB ? { ...out, byStat } : out;
    }
    default:
      return unscored(UNSCORED.unknownKind);
  }
}
