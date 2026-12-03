// Winter Coach training logs: what a pupil (in the app) or a member of staff (at the gym desk) sends, what the
// coach's device checks, and what approving saves. Pure.
import type { Athlete, DataSnapshot, ISODate, Performance } from '../../types';
import type { Changes } from '../../store/changes';
import type { Config } from '../config';
import { daysBetween, isoWeek } from '../dates';
import { fullName } from '../display';
import { inWhiteSeason, whiteWeekKind } from '../white';
import { WORKOUTS } from './library';

export type TrainCard = 'E' | 'A' | 'S' | 'X' | 'H' | 'R';

/** The fields of a training log (the website's `trainlog` collection; firestore.rules checks each). */
export interface TrainLog {
  id: string;
  uid: string;
  email?: string;
  name?: string;
  athleteId: string;
  date: ISODate;
  kind: 'gym' | 'run';
  workout?: string;
  card: TrainCard;
  tier?: 1 | 2 | 3;
  minutes: number;
  /** How hard it felt, 0–10. */
  effort: number;
  hurt: boolean;
  bodyweight?: boolean;
  km?: number;
  sport?: 'ski' | 'snowboard' | 'none';
  by: 'pupil' | 'staff';
  /** The coach asked for evidence. */
  query?: string;
  /** The pupil's answer. */
  reply?: string;
  at?: string;
}

export type NewTrainLog = Omit<TrainLog, 'id' | 'uid' | 'email' | 'name' | 'query' | 'reply' | 'at'>;

/** A log checked on the pupil's phone before it is sent. Returns problems (empty = fine). */
export function checkTrainLog(log: NewTrainLog, today: ISODate): string[] {
  const out: string[] = [];
  if (log.date > today) out.push('The date is in the future.');
  if (daysBetween(log.date, today) > 14) out.push('Only sessions from the last 14 days can be logged.');
  if (!(log.minutes >= 1 && log.minutes <= 240)) out.push('Minutes must be between 1 and 240.');
  if (!(log.effort >= 0 && log.effort <= 10)) out.push('Effort is 0 to 10.');
  if (log.km != null && !(log.km > 0 && log.km <= 60)) out.push('Distance must be between 0 and 60 km.');
  if (log.card === 'R' && log.km && log.minutes && (log.minutes * 60) / log.km < 150) out.push('Faster than 2:30 per km: check the time and distance.');
  return out;
}

export interface TrainReview {
  athlete?: Athlete;
  warnings: string[];
  /** Saved without the coach looking (trusted runner, nothing to check). */
  auto: boolean;
  duplicate: boolean;
}

const accountKey = (log: Pick<TrainLog, 'email' | 'uid'>) => (log.email ? log.email.toLowerCase() : `uid:${log.uid}`);

/** What the coach should look at. Runners marked 'check', and anything odd, wait for the coach. */
export function reviewTrainLog(log: TrainLog, snapshot: DataSnapshot, today: ISODate): TrainReview {
  const athlete = snapshot.athletes.find((a) => a.id === log.athleteId);
  if (!athlete) return { warnings: ['This card is no longer on the roster.'], auto: false, duplicate: false };
  const warnings: string[] = [];
  if (log.by === 'pupil') {
    const key = accountKey(log);
    const other = snapshot.athletes.find((a) => a.id !== athlete.id && a.schoolAccounts?.includes(key));
    if (other) warnings.push(`This sign-in has sent logs for ${fullName(other)} before.`);
    if (athlete.schoolAccounts?.length && !athlete.schoolAccounts.includes(key)) warnings.push(`${fullName(athlete)}'s logs have come from a different sign-in before.`);
  }
  if (log.date > today) warnings.push('Dated in the future.');
  const duplicate = snapshot.performances.some((p) => p.id === perfIdFor(log) || (!p.deleted && p.kind === 'gym_session' && p.athleteId === athlete.id && p.date === log.date && p.gym?.card === log.card && p.gym?.workout === log.workout));
  if (duplicate) warnings.push('Already saved: the same card on the same day.');
  const check = athlete.trust === 'check';
  return { athlete, warnings, auto: !check && !warnings.length && !log.query, duplicate };
}

export const perfIdFor = (log: Pick<TrainLog, 'id'>) => `app-${log.id}`;

/** The gym session approving a log saves (a run outside is card R). Never feeds a rating. */
export function trainLogPerformance(log: TrainLog, config: Config, now: string): Performance {
  const w = log.workout ? WORKOUTS.find((x) => x.id === log.workout) : undefined;
  const raw = `${log.by === 'staff' ? 'Gym desk' : 'App'}: ${w ? w.title : log.card === 'R' ? 'Run outside' : `Card ${log.card}`}${log.tier ? ` (tier ${log.tier})` : ''}, ${log.minutes} min, effort ${log.effort}/10${log.km ? `, ${log.km} km` : ''}${log.bodyweight ? ', bodyweight' : ''}${log.hurt ? ', something hurt' : ''}${log.email ? ` · ${log.email}` : ''}`;
  return {
    id: perfIdFor(log),
    athleteId: log.athleteId,
    date: log.date,
    kind: 'gym_session',
    gym: {
      card: log.card,
      ...(log.tier && log.card !== 'R' ? { tier: log.tier } : {}),
      hurt: log.hurt,
      holiday: inWhiteSeason(log.date, config.winter.season) && whiteWeekKind(isoWeek(log.date), config.winter.season) === 'holiday',
      ...(log.workout ? { workout: log.workout } : {}),
      minutes: log.minutes,
      ...(log.bodyweight ? { bodyweight: true } : {}),
      ...(log.km ? { km: log.km } : {}),
      loggedBy: log.by,
    },
    effort: log.effort,
    verified: true,
    source: 'app',
    rawInput: raw,
    history: [],
    createdAt: now,
  };
}

/** Approve logs: gym sessions saved, the sender's sign-in remembered, and the runner's sport updated. */
export function approveTrainLogs(logs: TrainLog[], snapshot: DataSnapshot, config: Config, now: string): Changes {
  const perfs: Performance[] = [];
  const athletes = new Map<string, Athlete>();
  for (const log of logs) {
    const a = athletes.get(log.athleteId) ?? snapshot.athletes.find((x) => x.id === log.athleteId);
    if (!a) continue;
    if (snapshot.performances.some((p) => p.id === perfIdFor(log))) continue;
    perfs.push(trainLogPerformance(log, config, now));
    let next = a;
    if (log.by === 'pupil') {
      const key = accountKey(log);
      if (!(a.schoolAccounts ?? []).includes(key)) next = { ...next, schoolAccounts: [...(a.schoolAccounts ?? []), key] };
    }
    if (log.sport && log.sport !== (a.winterSport ?? 'ski')) next = { ...next, winterSport: log.sport };
    if (next !== a) athletes.set(a.id, next);
  }
  return { put: { ...(perfs.length ? { performances: perfs } : {}), ...(athletes.size ? { athletes: [...athletes.values()] } : {}) } };
}
