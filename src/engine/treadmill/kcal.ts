// Climb from calories. At the end of a run the treadmill shows time, distance and calories, but its incline
// readout is only the setting at that moment, not the hill the pupil actually climbed. The calories, though,
// were worked out by the console from everything that happened: like most commercial treadmills it uses the
// ACSM metabolic equations, which are linear in speed and in speed × grade, so summed over a whole session they
// depend only on three totals:
//
//   running:  VO2 (ml/kg) = 0.2 × distance (m) + 0.9 × climb (m) + 3.5 × minutes
//   walking:  VO2 (ml/kg) = 0.1 × distance (m) + 1.8 × climb (m) + 3.5 × minutes
//   kcal      = VO2 × body mass (kg) / 1000 × 5 kcal per litre of O2   (net: leave out the 3.5 × minutes)
//
// The intervals, the order of the hills and the changes of speed all cancel out: calories, distance and time
// give the climb exactly (to the console's rounding). The body mass is the CONSOLE's — the weight it assumes
// when nobody types one in (Quick Start) — so the pupil's own weight is never asked for, stored or needed. The
// coach calibrates each school treadmill once (a flat test, optionally an incline test) and the app learns the
// console's constant. See DECISIONS.md, "Treadmill climb from calories".

export type Gait = 'walk' | 'run' | 'mix';

export interface KcalModel {
  /** The body mass the console assumes on Quick Start (kg), or the equivalent constant found by calibration. */
  kg: number;
  /** Gross calories (resting 3.5 ml/kg/min included) as almost every console shows; false for net. */
  gross: boolean;
  /** Calibration: how the console's climb term compares with ACSM's (1 = exactly ACSM). */
  climbFactor: number;
  /** When the coach last calibrated it. */
  calibratedOn?: string;
}

export const DEFAULT_KCAL_MODEL: KcalModel = { kg: 70, gross: true, climbFactor: 1 };

const COEF: Record<'walk' | 'run', { h: number; v: number }> = { walk: { h: 0.1, v: 1.8 }, run: { h: 0.2, v: 0.9 } };

/** Walking under 6.5 km/h on average, running over 7.5, a walk–jog mix between. */
export function gaitFor(avgKmh: number): Gait {
  return avgKmh < 6.5 ? 'walk' : avgKmh > 7.5 ? 'run' : 'mix';
}

/** What the console would show for a session (ACSM), rounded as consoles do. */
export function consoleKcal(distanceM: number, climbM: number, minutes: number, gait: 'walk' | 'run', m: KcalModel = DEFAULT_KCAL_MODEL): number {
  const c = COEF[gait];
  const ml = c.h * distanceM + c.v * m.climbFactor * climbM + (m.gross ? 3.5 * minutes : 0);
  return (ml * m.kg * 5) / 1000;
}

function solveClimb(kcal: number, distanceM: number, minutes: number, gait: 'walk' | 'run', m: KcalModel): number {
  const c = COEF[gait];
  const ml = (kcal * 1000) / (5 * m.kg);
  return (ml - c.h * distanceM - (m.gross ? 3.5 * minutes : 0)) / (c.v * m.climbFactor);
}

export interface ClimbEstimate {
  /** Best estimate, metres. */
  climbM: number;
  /** Average incline over the whole session, %. */
  gradePct: number;
  /** The honest range (console rounding, and walk vs run when it was a mix). */
  lowM: number;
  highM: number;
  gait: Gait;
  /** Why the number may be wrong; empty when it is clean. */
  flags: string[];
}

/**
 * The climb hidden in a console's calories. `maxInclinePct` is the steepest the treadmill goes: a result above
 * it means the console was not on Quick Start (someone typed a weight in) or it is not calibrated.
 */
export function climbFromKcal(input: { kcal: number; distanceKm: number; timeSec: number; gait?: Gait; model?: KcalModel; maxInclinePct?: number }): ClimbEstimate {
  const m = input.model ?? DEFAULT_KCAL_MODEL;
  const D = input.distanceKm * 1000;
  const T = input.timeSec / 60;
  const gait = input.gait ?? gaitFor(input.distanceKm / (input.timeSec / 3600));
  const gaits: ('walk' | 'run')[] = gait === 'mix' ? ['walk', 'run'] : [gait];
  const flags: string[] = [];
  const vals: number[] = [];
  for (const g of gaits) for (const k of [input.kcal - 0.5, input.kcal + 0.5]) vals.push(solveClimb(k, D, T, g, m));
  const mid = gaits.map((g) => solveClimb(input.kcal, D, T, g, m));
  const max = ((input.maxInclinePct ?? 15) / 100) * D;
  let best = mid.reduce((s, x) => s + x, 0) / mid.length;
  let low = Math.min(...vals);
  let high = Math.max(...vals);
  if (high < -0.02 * D) flags.push('Fewer calories than a flat run would burn: check the numbers, or the treadmill needs calibrating.');
  if (best > max * 1.05) flags.push(`More calories than this treadmill can explain even at ${input.maxInclinePct ?? 15}%: was a body weight typed into the console? Use Quick Start next time.`);
  const clamp = (x: number) => Math.max(0, Math.min(max, x));
  best = clamp(best);
  low = clamp(low);
  high = clamp(high);
  return { climbM: Math.round(best), gradePct: D > 0 ? Math.round((1000 * best) / D) / 10 : 0, lowM: Math.round(low), highM: Math.round(high), gait, flags };
}

/**
 * Calibrate a treadmill from one flat test on Quick Start (0% incline the whole way): the console's constant.
 * With an incline test as well, the climb term is checked too (climbFactor).
 */
export function calibrate(flat: { kcal: number; distanceKm: number; timeSec: number; gait: 'walk' | 'run' }, hill?: { kcal: number; distanceKm: number; timeSec: number; inclinePct: number; gait: 'walk' | 'run' }, gross = true): KcalModel {
  const unit = consoleKcal(flat.distanceKm * 1000, 0, flat.timeSec / 60, flat.gait, { kg: 1, gross, climbFactor: 1 });
  const kg = Math.round((flat.kcal / unit) * 10) / 10;
  let climbFactor = 1;
  if (hill && hill.inclinePct > 0) {
    const D = hill.distanceKm * 1000;
    const base = consoleKcal(D, 0, hill.timeSec / 60, hill.gait, { kg, gross, climbFactor: 1 });
    const climbTerm = consoleKcal(0, (D * hill.inclinePct) / 100, 0, hill.gait, { kg, gross: false, climbFactor: 1 });
    if (climbTerm > 0) climbFactor = Math.round(((hill.kcal - base) / climbTerm) * 100) / 100;
  }
  return { kg, gross, climbFactor: Math.max(0.3, Math.min(3, climbFactor)) };
}
