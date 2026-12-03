// Winter Coach engine: the decay model against the research pack's anchors, the recommender's rules, and the
// library's integrity. Fictional runners only.
import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import { EXERCISES, WORKOUTS, exercise, itemText } from './library';
import { formStat, maturityOf, simulateForm, tendonGap, type Stimulus } from './form';
import { engineTier, monotony, suggest, tierFor, trainingLevel, type DoneSession, type PlanInput } from './plan';

const START = '2026-12-07';
const at = (days: number) => addDays(START, days);
const E: Stimulus['qualities'] = ['vo2', 'lt', 're', 'speed', 'power', 'achilles'];
const A: Stimulus['qualities'] = ['strength', 'achilles', 'patellar', 'power', 're'];

/** Two sessions a week: an Engine card on Tuesday and a strength card on Friday, effort 7. */
function twiceWeekly(weeks: number): Stimulus[] {
  return Array.from({ length: weeks }, (_, w) => [
    { date: at(w * 7 + 1), qualities: E, effort: 7 },
    { date: at(w * 7 + 4), qualities: A, effort: 7 },
  ]).flat();
}

const last = (days: ReturnType<typeof simulateForm>) => days.at(-1)!.state;

describe('Winter Form decay (report anchors)', () => {
  it('complete cessation: the Achilles loses ~20–33% in 4 weeks, VO2max ~10–20% in 8 weeks, strength holds for ~3 weeks', () => {
    const four = last(simulateForm({ start: START, end: at(27), stimuli: [], sport: 'none', maturity: 'post' }));
    expect(four.achilles).toBeGreaterThan(0.67);
    expect(four.achilles).toBeLessThan(0.8);
    expect(four.strength).toBeGreaterThan(0.97);
    const eight = last(simulateForm({ start: START, end: at(55), stimuli: [], sport: 'none', maturity: 'post' }));
    expect(1 - eight.vo2).toBeGreaterThan(0.1);
    expect(1 - eight.vo2).toBeLessThan(0.2);
    expect(eight.re).toBeGreaterThan(0.9);
  });

  it('two short sessions a week plus skiing hold everything but threshold; a third (aerobic) session holds threshold too', () => {
    const two = last(simulateForm({ start: START, end: at(83), stimuli: twiceWeekly(12), sport: 'ski', maturity: 'post' }));
    for (const q of ['vo2', 're', 'strength', 'power', 'achilles', 'patellar', 'speed'] as const) expect(two[q]).toBeGreaterThanOrEqual(0.94);
    // One interval session a week still lets threshold slip (report: −4% to −5% in 3–4 weeks).
    expect(two.lt).toBeLessThan(0.94);
    const third = Array.from({ length: 12 }, (_, w) => ({ date: at(w * 7 + 6), qualities: E, effort: 7 }));
    const three = last(simulateForm({ start: START, end: at(83), stimuli: [...twiceWeekly(12), ...third], sport: 'ski', maturity: 'post' }));
    for (const v of Object.values(three)) expect(v).toBeGreaterThanOrEqual(0.94);
  });

  it('skiing alone keeps the knee tendon and quads but not the Achilles (the spring tendon trap)', () => {
    const s = last(simulateForm({ start: START, end: at(83), stimuli: [], sport: 'ski', maturity: 'post' }));
    expect(s.patellar).toBeGreaterThan(0.9);
    expect(s.achilles).toBeLessThan(0.75);
    expect(tendonGap(s)).toBeGreaterThan(0.15);
  });

  it('pre-PHV runners lose strength faster than post-PHV on one session a week', () => {
    const once = Array.from({ length: 10 }, (_, w) => ({ date: at(w * 7 + 2), qualities: A, effort: 7 }));
    const pre = last(simulateForm({ start: START, end: at(69), stimuli: once, sport: 'none', maturity: 'pre' }));
    const post = last(simulateForm({ start: START, end: at(69), stimuli: once, sport: 'none', maturity: 'post' }));
    expect(post.strength).toBeGreaterThan(0.99);
    expect(pre.strength).toBeLessThan(post.strength);
  });

  it('a lost quality comes back with training (retraining time constants)', () => {
    const lost = last(simulateForm({ start: START, end: at(41), stimuli: [], sport: 'none', maturity: 'post' }));
    const third = Array.from({ length: 6 }, (_, w) => ({ date: at(42 + w * 7 + 6), qualities: E, effort: 7 }));
    const back = last(simulateForm({ start: at(42), end: at(42 + 41), stimuli: [...twiceWeekly(6).map((s) => ({ ...s, date: addDays(s.date, 42) })), ...third], sport: 'none', maturity: 'post', initial: lost }));
    expect(back.vo2).toBeGreaterThan(lost.vo2 + 0.05);
    expect(back.achilles - lost.achilles).toBeLessThan(back.vo2 - lost.vo2 + 0.1);
  });

  it('easy sessions do not hold threshold (intensity matters, Hickson 1985)', () => {
    const easy = twiceWeekly(8).map((s) => ({ ...s, effort: 3 }));
    const s = last(simulateForm({ start: START, end: at(55), stimuli: easy, sport: 'none', maturity: 'post' }));
    expect(s.lt).toBeLessThan(0.9);
    expect(s.achilles).toBeGreaterThan(0.95);
  });

  it('a treadmill test re-anchors a quality, even above the autumn level', () => {
    const s = last(simulateForm({ start: START, end: at(20), stimuli: [], anchors: [{ date: at(20), qualities: ['speed'], value: 1.04 }], sport: 'ski', maturity: 'post' }));
    expect(s.speed).toBe(1.04);
  });

  it('Winter Form scales the card rating', () => {
    const s = { vo2: 0.95, lt: 0.9, re: 1, strength: 1, power: 1, achilles: 1, patellar: 1, speed: 1 };
    expect(formStat(80, s, 'END')).toBe(74);
    expect(formStat(80, s, 'ARM')).toBe(80);
  });

  it('maturity from year group and sex', () => {
    expect(maturityOf('Y7', 'F')).toBe('pre');
    expect(maturityOf('Y8', 'F')).toBe('circa');
    expect(maturityOf('Y8', 'M')).toBe('pre');
    expect(maturityOf('Y10', 'M')).toBe('circa');
    expect(maturityOf('Y12', 'M')).toBe('post');
  });
});

const base = (extra: Partial<PlanInput> = {}): PlanInput => ({
  athlete: { yearGroup: 'Y10', sex: 'F', plates: { ankle: 3, calf: 3, control: 3 }, fiveKSec: 24 * 60 },
  maturity: 'post',
  sport: 'ski',
  today: '2027-01-12',
  done: [],
  bodyweightOnly: false,
  holiday: false,
  weeklyTarget: 2,
  weeklyCap: 3,
  ...extra,
});

describe('the suggestion', () => {
  it('levels from the plates, capped by age and maturity; tier 3 needs a Summit pass', () => {
    expect(trainingLevel({ yearGroup: 'Y12', sex: 'M', plates: { ankle: 5, calf: 5, control: 4 } }, 'post').level).toBe(4);
    expect(trainingLevel({ yearGroup: 'Y12', sex: 'M', plates: { ankle: 5, calf: 2, control: 4 } }, 'post')).toEqual({ level: 3, jumpCap: 1 });
    expect(trainingLevel({ yearGroup: 'Y7', sex: 'F', plates: { ankle: 5, calf: 5, control: 5 } }, 'pre').level).toBe(2);
    expect(trainingLevel({ yearGroup: 'Y9', sex: 'F' }, 'post').level).toBe(2);
    expect(tierFor(4, false)).toBe(2);
    expect(tierFor(4, true)).toBe(3);
    expect(engineTier({ yearGroup: 'Y8', sex: 'M', fiveKSec: 19 * 60 }, 2)).toBe(1);
    expect(engineTier({ yearGroup: 'Y12', sex: 'M', fiveKSec: 19 * 60, summitPass: true }, 3)).toBe(3);
  });

  it('after an Engine card on Monday, the strength card is next (Ski Fix for a skier)', () => {
    const done: DoneSession[] = [{ date: '2027-01-11', workout: 'E-pyramid', card: 'E', effort: 6, minutes: 30 }];
    const s = suggest(base({ done }));
    expect(s.workout?.id).toBe('S-ski');
    expect(s.code).toBe('S2');
    expect(s.why.join(' ')).toMatch(/1 more session/);
  });

  it('snowboarders get the snowboard Ski Fix; pre-PHV runners the growth-smart card; holidays the home card', () => {
    const e: DoneSession[] = [{ date: '2027-01-11', workout: 'E-base', card: 'E', effort: 5 }];
    expect(suggest(base({ done: e, sport: 'snowboard' })).workout?.id).toBe('S-board');
    expect(suggest(base({ done: e, sport: 'none', maturity: 'pre', athlete: { yearGroup: 'Y7', sex: 'F' } })).workout?.id).toBe('A-growth');
    expect(suggest(base({ holiday: true })).workout?.card).toBe('H');
  });

  it('rests after the weekly cap, after a session today, or when the week is monotonous', () => {
    const three: DoneSession[] = ['2027-01-11', '2027-01-12', '2027-01-13'].map((date) => ({ date, card: 'X' }));
    expect(suggest(base({ today: '2027-01-14', done: three })).rest).toMatch(/3 sessions/);
    expect(suggest(base({ done: [{ date: '2027-01-12', card: 'E' }] })).rest).toMatch(/Already done today/);
    const daily: DoneSession[] = [0, 1, 2, 3, 4].map((i) => ({ date: addDays('2027-01-08', i), card: 'X', effort: 7, minutes: 30 }));
    expect(monotony(daily, '2027-01-12').sessions).toBe(5);
    expect(suggest(base({ done: daily })).rest).toBeTruthy();
  });

  it('short sleep, exams or soreness give the easier version; something that hurt brings up the pain rules', () => {
    const s = suggest(base({ readiness: { sleptWell: false, soreness: 2, exams: false }, done: [{ date: '2027-01-11', card: 'E' }] }));
    expect(s.easy).toBe(true);
    expect(s.workout?.id).toBe('X-express');
    const h = suggest(base({ done: [{ date: '2027-01-10', card: 'A', hurt: true }] }));
    expect(h.why.join(' ')).toMatch(/2\/10/);
  });

  it('bodyweight only never suggests a treadmill card', () => {
    for (const today of ['2027-01-12', '2027-01-13']) expect(suggest(base({ today, bodyweightOnly: true })).workout?.needsTreadmill).toBeFalsy();
  });
});

describe('the library', () => {
  it('every workout uses known exercises, and every exercise has a level prescription for L1–L4', () => {
    for (const w of WORKOUTS) for (const b of w.blocks) for (const i of [...b.gym, ...(b.bodyweight ?? [])]) expect(() => exercise(i.ex)).not.toThrow();
    for (const e of EXERCISES) expect(e.rx).toHaveLength(4);
  });

  it('every workout has a bodyweight-only way through, and nearly every exercise links a demonstration', () => {
    for (const w of WORKOUTS) for (const b of w.blocks) for (const i of b.bodyweight ?? b.gym) expect(itemText(i, 2, true).name).toBeTruthy();
    const linked = EXERCISES.filter((e) => e.video || e.guide);
    expect(linked.length).toBeGreaterThanOrEqual(EXERCISES.length - 2);
    for (const e of EXERCISES) for (const v of [e.video, e.guide]) if (v) expect(v.url).toMatch(/^https:\/\//);
  });

  it('covers every White Season card letter and tier', () => {
    for (const card of ['E', 'A', 'S', 'X', 'H'] as const) for (const t of [1, 2, 3] as const) if (card !== 'E' || t) expect(WORKOUTS.some((w) => w.card === card && w.tiers.includes(t))).toBe(true);
  });
});
