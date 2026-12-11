// The Winter Coach's suggestion: which card to do today, at what level, and why. Pure.
// Rules from the research pack (Dec 2026): two short sessions a week keep fitness if the intensity stays
// (Hickson; Spiering 2021): one Engine (incline treadmill: aerobic + springs) and one strength/tendon card (A, or
// S for skiers and snowboarders). Pre-PHV runners need strength twice a week (Faigenbaum 2009). Strength sessions
// 48 h apart. Level from the 3-plate screen (lowest plate caps the jumps), capped by maturity; tier 3 (Summit)
// needs a Summit pass. Readiness: short sleep, exams or soreness → an easier option with no penalty. Pain rules
// override everything. Load: Foster's monotony (> 2.0) and more than 4 sessions in 7 days → a rest suggestion.
import type { ISODate } from '../../types';
import { addDays, daysBetween } from '../dates';
import { KNEE_CARE_RULES, KNEE_CARE_SKIP, kneeSafe, WORKOUTS, type CardLetter, type Level, type Workout } from './library';
import { QUALITIES, type FormState, type Maturity, type Quality, type Sport } from './form';

export interface PlanAthlete {
  yearGroup: string;
  sex: 'M' | 'F';
  summitPass?: boolean;
  /** ARM plate levels (0–5) when tested: ankle, calf, control. */
  plates?: { ankle?: number; calf?: number; control?: number };
  /** Predicted 5 km (seconds) when known. */
  fiveKSec?: number;
}

export interface DoneSession {
  date: ISODate;
  /** Workout id when known (app / gym desk), else the card letter alone (paper sheet). */
  workout?: string;
  card: CardLetter | 'R';
  effort?: number;
  minutes?: number;
  hurt?: boolean;
  /** Run outside: km and metres climbed when known (a watch file). */
  km?: number;
  climbM?: number;
}

export interface Readiness {
  /** Slept 8 hours or more. */
  sleptWell: boolean;
  /** Muscle soreness 1 (none) – 5 (very sore). */
  soreness: number;
  exams: boolean;
}

export interface PlanInput {
  athlete: PlanAthlete;
  maturity: Maturity;
  sport: Sport;
  today: ISODate;
  /** Sessions logged recently (at least the last 14 days). */
  done: DoneSession[];
  readiness?: Readiness;
  bodyweightOnly: boolean;
  /** Holiday week: no school gym. */
  holiday: boolean;
  form?: FormState;
  weeklyTarget: number;
  weeklyCap: number;
  /** Knee care (set on the runner's phone): no hops, jumps or running; holds and incline walking instead. */
  kneeCare?: boolean;
}

export interface Suggestion {
  workout?: Workout;
  /** Sheet code, e.g. "A2". */
  code?: string;
  tier: 1 | 2 | 3;
  level: Level;
  /** Why this one (plain words, shown to the pupil). */
  why: string[];
  /** Easier version because of sleep, exams or soreness. */
  easy: boolean;
  /** Rest is the right call today. */
  rest?: string;
  /** Stop: tell a member of staff / the coach. */
  stop?: string;
  alternatives: Workout[];
  doneThisWeek: number;
  target: number;
}

const yearNum = (yg: string) => Number(/^Y(\d+)$/.exec(yg)?.[1] ?? 13);

/** Training level L1–L4 from the screen (median plate, lowest caps), year group and maturity (report §2). */
export function trainingLevel(a: PlanAthlete, maturity: Maturity): { level: Level; jumpCap: Level } {
  const y = yearNum(a.yearGroup);
  const grades = [a.plates?.ankle, a.plates?.calf, a.plates?.control].filter((g): g is number => g != null);
  let level: Level;
  let jumpCap: Level = 4;
  if (!grades.length) level = y <= 8 ? 1 : 2;
  else {
    const sorted = [...grades].sort((p, q) => p - q);
    const median = sorted[Math.floor(sorted.length / 2)];
    const low = sorted[0];
    level = median <= 1 ? 1 : median <= 3 ? 2 : median === 4 ? 3 : 4;
    if (level === 4 && low < 3) level = 3;
    jumpCap = low <= 2 ? 1 : low === 3 ? 2 : low === 4 ? 3 : 4;
  }
  const cap: Level = maturity === 'pre' ? 2 : maturity === 'circa' ? 3 : 4;
  if (y <= 8) level = Math.min(level, 2) as Level;
  level = Math.min(level, cap) as Level;
  return { level, jumpCap: Math.min(jumpCap, cap) as Level };
}

/** Card tier from level: L1 → Base, L2–L3 → Mid, L4 → Summit (needs a pass). */
export function tierFor(level: Level, summitPass: boolean | undefined): 1 | 2 | 3 {
  return level === 1 ? 1 : level === 4 && summitPass ? 3 : 2;
}

/** Engine tier from the 5 km prediction and age (incline treadmill sessions 1–6). */
export function engineTier(a: PlanAthlete, tier: 1 | 2 | 3): 1 | 2 | 3 {
  const y = yearNum(a.yearGroup);
  const t = a.fiveKSec;
  let e: 1 | 2 | 3 = t == null ? (y <= 8 ? 1 : 2) : t > 27 * 60 ? 1 : t > 21 * 60 ? 2 : 3;
  if (y <= 8) e = 1;
  if (e === 3 && (y < 11 || !a.summitPass)) e = 2;
  return Math.min(e, Math.max(tier, 1) + 1) as 1 | 2 | 3;
}

const strengthCards: CardLetter[] = ['A', 'S', 'X', 'H'];

function eligible(w: Workout, tier: 1 | 2 | 3, input: PlanInput): boolean {
  const y = yearNum(input.athlete.yearGroup);
  if (!w.tiers.includes(tier)) return false;
  if (w.minYear && y < w.minYear) return false;
  if (w.sport && w.sport !== input.sport) return false;
  if (w.needsTreadmill && (input.bodyweightOnly || input.holiday)) return false;
  if (w.kneeOnly && !input.kneeCare) return false;
  if (input.kneeCare && ((w.card === 'E' && !w.kneeOnly) || KNEE_CARE_SKIP.has(w.id))) return false;
  if (w.maxPerWeek && input.done.filter((d) => d.workout === w.id && daysBetween(d.date, input.today) < 7).length >= w.maxPerWeek) return false;
  return true;
}

/** The least recently done of the candidates (variety without randomness). */
function rotate(cands: Workout[], done: DoneSession[]): Workout | undefined {
  const lastDone = (w: Workout) => done.filter((d) => d.workout === w.id).reduce<string>((a, d) => (d.date > a ? d.date : a), '');
  return [...cands].sort((a, b) => (lastDone(a) < lastDone(b) ? -1 : lastDone(a) > lastDone(b) ? 1 : 0))[0];
}

/** Foster (1998) monotony over the last 7 days of session loads (effort × minutes; rest days count as 0). */
export function monotony(done: DoneSession[], today: ISODate): { load: number; monotony: number; strain: number; sessions: number } {
  const daily = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, -i);
    return done.filter((d) => d.date === day).reduce((a, d) => a + (d.effort ?? 5) * (d.minutes ?? 25), 0);
  });
  const load = daily.reduce((a, b) => a + b, 0);
  const mean = load / 7;
  const sd = Math.sqrt(daily.reduce((a, b) => a + (b - mean) ** 2, 0) / 6);
  const mono = sd > 0 ? mean / sd : load > 0 ? Infinity : 0;
  return { load, monotony: mono, strain: load * (Number.isFinite(mono) ? mono : 0), sessions: done.filter((d) => daysBetween(d.date, today) >= 0 && daysBetween(d.date, today) < 7).length };
}

/** Monday of the week containing `day`. */
function mondayOf(day: ISODate): ISODate {
  const dow = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}

export function suggest(input: PlanInput): Suggestion {
  const { athlete, maturity, today, done } = input;
  const { level } = trainingLevel(athlete, maturity);
  const tier = tierFor(level, athlete.summitPass);
  const monday = mondayOf(today);
  const thisWeek = done.filter((d) => d.date >= monday && d.date <= today);
  const days = new Set(thisWeek.map((d) => d.date)).size;
  const base: Omit<Suggestion, 'why' | 'easy' | 'alternatives'> = { tier, level, doneThisWeek: days, target: input.weeklyTarget };
  const why: string[] = [];

  // Pain first: anything that hurt in the last 7 days.
  const hurt = done.filter((d) => d.hurt && daysBetween(d.date, today) >= 0 && daysBetween(d.date, today) < 7);
  if (hurt.length) {
    why.push('Something hurt this week. Muscle ache is fine; growth-plate pain must stay at 2/10 or less, during and the next morning. Pinpoint bone pain: no running or jumping until the coach says.');
  }
  const loadNow = monotony(done, today);
  if (days >= input.weeklyCap || loadNow.sessions >= 5 || (loadNow.monotony > 2 && loadNow.sessions >= 4)) {
    return { ...base, why: ['Rest is training: your body builds fitness between sessions.'], easy: false, rest: days >= input.weeklyCap ? `You have done ${days} sessions this week, the most that counts. Rest, ski, enjoy it.` : 'Lots of hard days in a row: take a rest or play day.', alternatives: [] };
  }
  if (done.some((d) => d.date === today)) {
    return { ...base, why: ['One session a day is the most that counts. Come back tomorrow (or the day after for legs).'], easy: false, rest: 'Already done today.', alternatives: [] };
  }

  const r = input.readiness;
  const easy = !!r && (!r.sleptWell || r.exams || r.soreness >= 4) || hurt.length > 0;
  if (r && !r.sleptWell) why.push('Short on sleep: the easier version today, no penalty.');
  if (r?.exams) why.push('Exam week: a short session clears the head. The easier version is fine.');
  if (r && r.soreness >= 4) why.push('Sore legs: keep it light today.');

  const yesterdayStrength = done.some((d) => daysBetween(d.date, today) === 1 && strengthCards.includes(d.card as CardLetter));
  const hadE = thisWeek.some((d) => d.card === 'E' || d.card === 'R');
  const hadStrength = thisWeek.some((d) => strengthCards.includes(d.card as CardLetter));

  // Which family: the one missing this week; if both or neither, the one whose qualities have slipped most.
  const avg = (qs: Quality[]) => (input.form ? qs.reduce((a, q) => a + input.form![q], 0) / qs.length : 1);
  const aerobic = avg(['vo2', 'lt', 'speed']);
  const tendon = avg(['achilles', 'strength', 'power']);
  let family: 'E' | 'strength';
  if (input.holiday || input.bodyweightOnly) family = 'strength';
  else if (!hadE && hadStrength) family = 'E';
  else if (hadE && !hadStrength) family = 'strength';
  else family = tendon < aerobic ? 'strength' : 'E';
  if (family === 'strength' && yesterdayStrength && !input.holiday && !input.bodyweightOnly) family = 'E';
  if (maturity === 'pre' && hadE && family === 'E') family = 'strength';

  let cands: Workout[];
  if (family === 'E') {
    const et = engineTier(athlete, tier);
    cands = WORKOUTS.filter((w) => w.card === 'E' && eligible(w, et, input));
    if (easy && input.kneeCare) cands = WORKOUTS.filter((w) => w.id === 'E-hike-steady');
    else if (easy) cands = cands.filter((w) => w.id === 'E-base' || w.id === 'E-form').concat(WORKOUTS.filter((w) => w.id === 'E-base'));
    why.push(hadStrength ? 'Strength is done this week; now the engine.' : 'Your aerobic engine fades fastest without running: an incline session keeps it.');
  } else {
    const letters: CardLetter[] = input.holiday ? ['H'] : input.bodyweightOnly ? ['X', 'H'] : input.sport !== 'none' ? ['S'] : maturity === 'pre' ? ['A'] : ['A'];
    cands = WORKOUTS.filter((w) => letters.includes(w.card) && eligible(w, tier, input));
    if (maturity === 'pre' && !input.holiday && !input.bodyweightOnly) cands = cands.filter((w) => w.id === 'A-growth' || w.tiers.includes(tier));
    if (easy) cands = WORKOUTS.filter((w) => w.id === (input.holiday ? 'H-home' : 'X-express'));
    if (input.sport === 'ski') why.push('Ski boots switch the Achilles off: the Ski Fix keeps it springy and protects your knees.');
    else if (input.sport === 'snowboard') why.push('The Ski Fix for boarders: even up both legs, and wrists and shoulders ready for falls.');
    else why.push('Strength and Achilles: the qualities that slip quietly while you are not running.');
    if (tendon < 0.9) why.push(`Your tendon and strength Form is at ${Math.round(tendon * 100)}%: this card brings it back.`);
  }
  if (input.kneeCare) {
    why.push(KNEE_CARE_RULES[0], KNEE_CARE_RULES[1]);
    if (hurt.length) why.push('It hurt recently: stick to the steady climb and the holds until the knee is quiet the next morning. ' + KNEE_CARE_RULES[2]);
  }
  const picked = rotate(cands, done) ?? WORKOUTS.find((w) => w.id === 'X-express');
  const workout = picked && input.kneeCare ? kneeSafe(picked) : picked;
  const t = workout && workout.tiers.includes(tier) ? tier : workout ? (workout.tiers.reduce((a, b) => (Math.abs(b - tier) < Math.abs(a - tier) ? b : a)) as 1 | 2 | 3) : tier;
  if (days < input.weeklyTarget) why.push(`${input.weeklyTarget - days} more session${input.weeklyTarget - days === 1 ? '' : 's'} this week keeps your Winter Shield on.`);
  const alternatives = WORKOUTS.filter((w) => w.id !== workout?.id && eligible(w, w.tiers.includes(tier) ? tier : w.tiers[0], input))
    .slice(0, 6)
    .map((w) => (input.kneeCare ? kneeSafe(w) : w));
  return { ...base, tier: t, workout, code: workout ? `${workout.card}${t}` : undefined, why, easy, alternatives };
}

/** The qualities a done session trains (for Winter Form). Paper-sheet entries carry only the card letter. */
export function sessionQualities(d: Pick<DoneSession, 'workout' | 'card' | 'effort' | 'minutes' | 'km' | 'climbM'>): Quality[] {
  const w = d.workout ? WORKOUTS.find((x) => x.id === d.workout) : undefined;
  if (w) return w.qualities;
  switch (d.card) {
    case 'E':
      return ['vo2', 'lt', 're', 'speed', 'power', 'achilles'];
    case 'A':
      return ['strength', 'achilles', 'patellar', 'power', 're'];
    case 'S':
      return ['strength', 'achilles', 'patellar', 'power'];
    case 'X':
    case 'H':
      return ['strength', 'achilles', 'power'];
    case 'R':
      // A hilly run (15 m or more of climb per km, e.g. 75 m over 5 km) also loads uphill power.
      return [...((d.minutes ?? 20) >= 20 ? (['vo2', 'lt', 're', 'speed', 'achilles'] as Quality[]) : (['re', 'achilles'] as Quality[])), ...(d.climbM && d.km && d.climbM / d.km >= 15 ? (['power'] as Quality[]) : [])];
  }
  return QUALITIES;
}
