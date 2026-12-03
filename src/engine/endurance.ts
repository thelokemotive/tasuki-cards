// END and CLB for long efforts and big climbs (Dec 2026). Pure: every constant comes from config.
//
// Why: the age-grade standards are built from the best runners in the world, who slow very little as a race gets
// longer (from 5 km to the marathon, about Riegel 1.06–1.09). A typical club runner slows more: about Riegel 1.15
// (Vickers & Vertosick 2016, recreational runners). So under the plain age grade, a pupil's 30 km mountain race
// scored lower than their parkrun, and END (the best result) never moved for it. Two credits put that right, both
// on the age grade before it becomes a score:
//
//   durability(D) = typical(D) × bonus(D) for D > D0 (D = effort km, D0 = 5 km), at most maxCredit
//     typical(D) = (D ÷ D0)^1.15 ÷ (Std(D) ÷ Std(D0))   how much more a typical club runner slows than the
//                                                      standard for this age and sex (never below 1)
//     bonus(D)   = exp(κ × ln(D ÷ D0)²)                κ = 0.015: nothing at 5 km, more and more the further you go
//   vertical(H)   = exp(κv × ln(H ÷ H0)²) for H > H0     (H = metres climbed, H0 = 150 m, κv = 0.005; CLB only)
//
// So a runner who slows like a typical club runner keeps their level as races get longer and earns the bonus on
// top: the longer the race, the bigger the bonus (a half marathon ×1.03, a marathon ×1.07, 50 km with 2,500 m
// ×1.12). A runner who holds pace better than that climbs faster still; one who slows more is not marked down for
// going long. The standards themselves slow a lot past the marathon (the 100 km record is an hour slower than a
// Riegel line from the marathon), and typical(D) follows them, so ultras are not counted twice.
import type { Sex } from '../types';
import type { Config } from './config';
import type { PerfContext } from './perf';
import { standardTime } from './standards';
import type { StatScoreWorking } from './types';

/** exp(κ × ln(x ÷ pivot)²) above the pivot, 1 at or below it. */
function progressive(x: number | undefined, pivot: number, kappa: number): number {
  if (!(x != null && Number.isFinite(x) && x > pivot && pivot > 0 && kappa > 0)) return 1;
  const l = Math.log(x / pivot);
  return Math.exp(kappa * l * l);
}

/** The parts of END's durability credit for an effort of dEff km (all 1 when switched off or at 5 km or less). */
export interface Durability {
  /** typical × bonus, at most maxCredit. */
  credit: number;
  /** How much more a typical club runner slows than the standard, from 5 km to this effort (≥ 1). */
  typical: number;
  /** The distance bonus. */
  bonus: number;
}

const NO_CREDIT: Durability = { credit: 1, typical: 1, bonus: 1 };

/** END's durability credit for an effort of dEff km, for this age and sex. */
export function durability(dEff: number | undefined, age: number, sex: Sex, config: Config): Durability {
  const d = config.end.durability;
  if (!d.enabled || dEff == null || !Number.isFinite(dEff) || !(dEff > d.pivotKm) || !(d.pivotKm > 0)) return NO_CREDIT;
  const stdRatio = standardTime(age, sex, dEff, config) / standardTime(age, sex, d.pivotKm, config);
  const typical = stdRatio > 0 ? Math.max(1, Math.pow(dEff / d.pivotKm, d.typicalExponent) / stdRatio) : 1;
  const bonus = progressive(dEff, d.pivotKm, d.kappa);
  return { credit: Math.min(Math.max(1, d.maxCredit), typical * bonus), typical, bonus };
}

/** CLB's vertical credit for climbM metres of climb (1 when switched off or at 150 m or less), at most maxCredit. */
export function verticalCredit(climbM: number | undefined, config: Config): number {
  const v = config.clb.vertical;
  return v.enabled ? Math.min(Math.max(1, v.maxCredit), progressive(climbM, v.pivotM, v.kappa)) : 1;
}

/** A climb's effort in km: horizontal km + metres climbed × kmPer100m ÷ 100 (Scarf's 8 : 1 by default). */
export function climbEffortKm(horizKm: number, gainM: number, config: Config): number {
  return horizKm + (gainM * config.clb.split.kmPer100m) / 100;
}

/** The GPX climbs usable for a CLB split, or undefined (switched off, too little climb, no times). */
export function climbSplit(ctx: PerfContext, config: Config): { horizKm: number; gainM: number; sec: number } | undefined {
  const s = config.clb.split;
  const c = ctx.perf.gpx?.climbing;
  if (!s.enabled || !c || c.sec == null || !(c.sec > 0) || !(c.gainM >= s.minGainM) || !(c.horizKm > 0)) return undefined;
  return { horizKm: c.horizKm, gainM: c.gainM, sec: c.sec };
}

const durabilityWorking = (d: Durability) => ({ durability: d.credit, durabilityTypical: d.typical, durabilityBonus: d.bonus });

/**
 * END working for a timed, age-graded run: the run's age grade × the durability credit for its effort.
 * Undefined when the credit is 1 (END is then the ordinary Run Score).
 */
export function endWorking(ag: number, dEff: number | undefined, age: number, sex: Sex, config: Config): StatScoreWorking | undefined {
  const d = durability(dEff, age, sex, config);
  if (d.credit === 1) return undefined;
  return { ageGrade: ag, ...durabilityWorking(d), vertical: 1, creditedAgeGrade: ag * d.credit };
}

/**
 * CLB working for a timed, age-graded hill run or climb course. With GPX climbs: their own age grade (time on
 * the climbs against the standard for their effort). Otherwise the whole run's age grade. Then × the durability
 * credit for the whole effort (vertical.withDurability; a long race is not marked down for being long) × the
 * vertical credit for the metres climbed. Undefined when nothing changes it (CLB is then the Run Score).
 */
export function clbWorking(ctx: PerfContext, ag: number, age: number, sex: Sex, config: Config): StatScoreWorking | undefined {
  const v = config.clb.vertical;
  const split = climbSplit(ctx, config);
  const d = v.enabled && v.withDurability ? durability(ctx.dEff, age, sex, config) : NO_CREDIT;
  if (split) {
    const effortKm = climbEffortKm(split.horizKm, split.gainM, config);
    const standardSec = standardTime(age, sex, effortKm, config);
    const climbAG = standardSec / split.sec;
    const vertical = verticalCredit(split.gainM, config);
    return { ageGrade: climbAG, ...durabilityWorking(d), vertical, climbM: split.gainM, split: { ...split, effortKm, standardSec }, creditedAgeGrade: climbAG * d.credit * vertical };
  }
  const vertical = verticalCredit(ctx.climbM, config);
  if (d.credit === 1 && vertical === 1) return undefined;
  return { ageGrade: ag, ...durabilityWorking(d), vertical, climbM: ctx.climbM, creditedAgeGrade: ag * d.credit * vertical };
}
