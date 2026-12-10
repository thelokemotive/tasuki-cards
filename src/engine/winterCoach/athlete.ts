// Winter Coach for one runner: their Winter Form (from every session they logged), the forecast ("keep it up"
// vs "stop now"), and the inputs for today's suggestion. Pure; called from deriveAll.
import type { Athlete, ISODate, Performance } from '../../types';
import type { Config } from '../config';
import type { AthleteRatings } from '../types';
import { addDays, daysBetween } from '../dates';
import { counts as countsForRatings } from '../perf';
import { inWhiteSeason, whiteWeekKind } from '../white';
import { isoWeek } from '../dates';
import { formStat, maturityOf, routine, simulateForm, statFactor, tendonGap, type Anchor, type FormState, type Maturity, type Sport, type Stimulus } from './form';
import { sessionQualities, type DoneSession } from './plan';
import type { CardLetter } from './library';

export const FORM_STATS = ['END', 'SPD', 'CLB', 'DSC', 'ARM'] as const;
export type FormStatKey = (typeof FORM_STATS)[number];

export interface StatForm {
  stat: FormStatKey;
  rating: number;
  /** Winter Form today. */
  now: number;
  /** In 14 days with two sessions a week. */
  keep: number;
  /** In 14 days with no sessions (skiing only). */
  skip: number;
  /** By the end of the season with no sessions from today. */
  spring: number;
}

export interface WinterForm {
  asOf: ISODate;
  sport: Sport;
  maturity: Maturity;
  state: FormState;
  /** Weekly samples (Sundays) since the season started, for the little chart. */
  history: { date: ISODate; state: FormState }[];
  stats: StatForm[];
  /** Strength far ahead of the Achilles (> 0.15): the spring tendon trap. */
  tendonAlert: boolean;
  /** A treadmill test faster than expected re-anchored the speed qualities on this date. */
  anchoredOn?: ISODate;
  anchorGain?: number;
  /** Sessions done (all sources), newest last: what the suggestion reads. */
  done: DoneSession[];
}

/** The sport a runner does this winter (set by the pupil in the app or by the coach). */
export function sportOf(a: Athlete): Sport {
  return a.winterSport ?? 'ski';
}

/** Every session that counts as training, from stored results: gym sessions and runs. */
export function doneSessions(perfs: Performance[], asOf: ISODate): DoneSession[] {
  const out: DoneSession[] = [];
  for (const p of perfs) {
    if (p.deleted || p.date > asOf) continue;
    if (p.kind === 'gym_session' && p.gym) {
      out.push({ date: p.date, workout: p.gym.workout, card: p.gym.card as CardLetter | 'R', effort: p.effort, minutes: p.gym.minutes, hurt: p.gym.hurt, ...(p.gym.km ? { km: p.gym.km } : {}), ...(p.gym.climbM ? { climbM: p.gym.climbM } : {}) });
    } else if (countsForRatings(p) && ['treadmill', 'race', 'relay_leg', 'parkrun', 'long_run', 'circuit', 'climb', 'descent', 'nav'].includes(p.kind)) {
      const race = p.kind === 'race' || p.kind === 'relay_leg' || p.kind === 'parkrun' || p.kind === 'circuit';
      out.push({ date: p.date, card: 'R', effort: p.effort ?? (race ? 9 : 6), minutes: p.timeSec ? Math.round(p.timeSec / 60) : 20 });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Riegel exponent for a young runner (report: 1.06 trained 15–18, 1.07–1.08 novices or 11–14). */
const riegelK = (yearGroup: string) => (Number(/^Y(\d+)$/.exec(yearGroup)?.[1] ?? 13) >= 11 ? 1.06 : 1.075);

/**
 * Treadmill time trials (2–3.5 km at ≥ 0.5% incline, effort 8+) re-anchor speed and the aerobic engine: their
 * 5 km equivalent against the runner's 5 km before the season. A treadmill trial runs ~2% slow (Miller 2019), so
 * it is credited by 2%.
 */
export function treadmillAnchors(perfs: Performance[], athlete: Athlete, preSeason5k: number | undefined, season: { start: ISODate; end: ISODate }): Anchor[] {
  if (!preSeason5k) return [];
  return perfs
    .filter((p) => !p.deleted && p.kind === 'treadmill' && p.date >= season.start && p.date <= season.end && (p.distanceKm ?? 0) >= 2 && (p.distanceKm ?? 0) <= 3.5 && (p.inclinePct ?? 0) >= 0.5 && (p.effort ?? 0) >= 8 && p.timeSec)
    .map((p) => {
      const t5 = p.timeSec! * (5 / p.distanceKm!) ** riegelK(athlete.yearGroup) * 0.98;
      const value = Math.max(0.7, Math.min(1.15, preSeason5k / t5));
      return { date: p.date, qualities: ['speed', 'vo2', 'lt'] as Anchor['qualities'], value };
    });
}

export function winterForm(input: { athlete: Athlete; perfs: Performance[]; ratings: AthleteRatings; config: Config; asOf: ISODate; preSeason5k?: number }): WinterForm | undefined {
  const { athlete, config, asOf } = input;
  const season = config.winter.season;
  if (!config.winter.whiteEnabled || asOf < season.start) return undefined;
  const end = asOf < season.end ? asOf : season.end;
  const done = doneSessions(input.perfs, asOf);
  const stimuli: Stimulus[] = done.map((d) => ({ date: d.date, qualities: sessionQualities(d), effort: d.effort }));
  const sport = sportOf(athlete);
  const maturity = maturityOf(athlete.yearGroup, athlete.sex);
  const anchors = treadmillAnchors(input.perfs, athlete, input.preSeason5k, season);
  const days = simulateForm({ start: season.start, end, stimuli, anchors, sport, maturity });
  const state = days.at(-1)?.state ?? simulateForm({ start: season.start, end: season.start, stimuli, sport, maturity })[0].state;

  const horizon = 14;
  // "Keep it up": an Engine card mid-week and a strength card at the weekend, effort 7.
  const week: Stimulus[][] = [[], [{ date: '', qualities: ['vo2', 'lt', 're', 'speed', 'power'], effort: 7 }], [], [], [{ date: '', qualities: ['strength', 'achilles', 'patellar', 'power', 're'], effort: 7 }], [], []];
  const recent = stimuli.filter((s) => daysBetween(s.date, end) < 14);
  const sim = (extra: Stimulus[], to: ISODate) => simulateForm({ start: addDays(end, 1), end: to, stimuli: [...recent, ...extra], sport, maturity, initial: state }).at(-1)?.state ?? state;
  const keepState = sim(routine(end, horizon, week), addDays(end, horizon));
  const skipState = sim([], addDays(end, horizon));
  const springState = season.end > end ? sim([], season.end) : state;

  const rating = (stat: FormStatKey) => {
    const s = stat === 'END' ? input.ratings.stats.END : stat === 'SPD' ? input.ratings.stats.SPD : stat === 'CLB' ? input.ratings.stats.CLB : stat === 'DSC' ? input.ratings.stats.DSC : input.ratings.stats.ARM;
    return s.locked ? undefined : s.value;
  };
  const stats: StatForm[] = [];
  for (const stat of FORM_STATS) {
    const r = rating(stat);
    if (r == null) continue;
    stats.push({ stat, rating: r, now: formStat(r, state, stat), keep: formStat(r, keepState, stat), skip: formStat(r, skipState, stat), spring: formStat(r, springState, stat) });
  }
  const history = days.filter((d, i) => i === days.length - 1 || new Date(`${d.date}T00:00:00Z`).getUTCDay() === 0).map((d) => ({ date: d.date, state: d.state }));
  const last = anchors.at(-1);
  return {
    asOf,
    sport,
    maturity,
    state,
    history,
    stats,
    tendonAlert: tendonGap(state) > 0.15,
    anchoredOn: last?.date,
    anchorGain: last ? last.value - 1 : undefined,
    done,
  };
}

/** Whether `date` is in a White Season holiday week (no school gym). */
export function isHolidayWeek(date: ISODate, config: Config): boolean {
  return inWhiteSeason(date, config.winter.season) && whiteWeekKind(isoWeek(date), config.winter.season) === 'holiday';
}

export { statFactor };

/**
 * Winter Form today on the runner's phone: the published state (as of the coach's last update) carried
 * forward to today with the sessions since (including ones still waiting for the coach), and the forecasts.
 */
export function formToday(form: WinterForm, extra: DoneSession[], today: ISODate, seasonEnd: ISODate): { state: FormState; stats: StatForm[]; withOne: StatForm[] } {
  const done = [...form.done, ...extra.filter((e) => e.date > form.asOf)];
  const stim = (ds: DoneSession[]) => ds.map((d) => ({ date: d.date, qualities: sessionQualities(d), effort: d.effort }));
  const run = (ds: DoneSession[], to: ISODate) =>
    to <= form.asOf ? form.state : simulateForm({ start: addDays(form.asOf, 1), end: to, stimuli: stim(ds), sport: form.sport, maturity: form.maturity, initial: form.state }).at(-1)!.state;
  const state = run(done, today);
  const week: Stimulus[][] = [[], [{ date: '', qualities: ['vo2', 'lt', 're', 'speed', 'power', 'achilles'], effort: 7 }], [], [], [{ date: '', qualities: ['strength', 'achilles', 'patellar', 'power', 're'], effort: 7 }], [], []];
  const fwd = (s: Stimulus[], to: ISODate) => simulateForm({ start: addDays(today, 1), end: to, stimuli: [...stim(done).filter((x) => daysBetween(x.date, today) < 14), ...s], sport: form.sport, maturity: form.maturity, initial: state }).at(-1)!.state;
  const in14 = addDays(today, 14);
  const keep = fwd(routine(today, 14, week), in14);
  const skip = fwd([], in14);
  const spring = seasonEnd > today ? fwd([], seasonEnd) : state;
  // One more session today (to show what a session saves over the next week).
  const in7 = addDays(today, 7);
  const oneMore = fwd([{ date: addDays(today, 1), qualities: ['vo2', 'lt', 're', 'speed', 'power', 'achilles', 'strength', 'patellar'], effort: 7 }], in7);
  const none7 = fwd([], in7);
  const stats = form.stats.map((s) => ({ ...s, now: formStat(s.rating, state, s.stat), keep: formStat(s.rating, keep, s.stat), skip: formStat(s.rating, skip, s.stat), spring: formStat(s.rating, spring, s.stat) }));
  const withOne = form.stats.map((s) => ({ ...s, now: formStat(s.rating, none7, s.stat), keep: formStat(s.rating, oneMore, s.stat), skip: formStat(s.rating, none7, s.stat), spring: 0 }));
  return { state, stats, withOne };
}
