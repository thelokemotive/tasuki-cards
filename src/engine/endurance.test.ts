// END and CLB for long efforts and big climbs (Dec 2026): the durability and vertical credits, big mountain races
// feeding CLB, CLB from GPX climbs alone, and old config versions reproducing old ratings. Fictional athletes only.
import { describe, expect, it } from 'vitest';
import type { Athlete, GpxSummary, Performance } from '../types';
import { cloneConfig, currentConfig, DEFAULT_CONFIG, PROGRESSIVE_MIGRATION, preProgressiveRules, progressiveMigration, withDefaults, type Config } from './config';
import { climbEffortKm, durability, verticalCredit } from './endurance';
import { makeLookup, resolveContext } from './perf';
import { freshFor, isHillRun, scoreFor, scorePerformance } from './scoring';
import { standardTime } from './standards';
import { computeAthleteRatings } from './stats';

const cfg = DEFAULT_CONFIG;
const old = preProgressiveRules(cfg);
const AS_OF = '2026-12-01';
const lookup = makeLookup([], []);

const ath = (age: number, sex: 'M' | 'F'): Athlete => ({
  id: 'a-ren',
  givenName: 'Ren',
  familyName: 'Fictional',
  preferredName: 'Ren',
  aliases: [],
  sex,
  yearGroup: 'Staff',
  dob: `${2026 - age}-06-01`,
  displayMode: 'full',
  absoluteBoardOptOut: false,
  avatar: { seed: 1, skinTone: 0, hairStyle: 0, hairColour: 0, kitColour: 'academy-navy', accessory: 'none' },
  active: true,
});
const ren = ath(15, 'M');

let n = 0;
const run = (km: number, climbM: number, timeSec: number, over: Partial<Performance> = {}): Performance => ({
  id: `p${++n}`,
  athleteId: 'a-ren',
  date: '2026-11-01',
  kind: 'race',
  distanceKm: km,
  climbM,
  timeSec,
  verified: true,
  source: 'coach',
  rawInput: '',
  history: [],
  ...over,
});
const score = (p: Performance, config: Config = cfg, a: Athlete = ren) => scorePerformance(resolveContext(p, lookup), a, config, AS_OF);
const h = (hh: number, mm: number) => hh * 3600 + mm * 60;

/** A runner who slows at Riegel `fade` on effort km from a 20:00 5 km (1.15 is a typical club runner). */
const fader = (km: number, climbM: number, fade = 1.15) => run(km, climbM, 1200 * ((km + climbM / 100) / 5) ** fade);

describe('the credits', () => {
  it('durability is nothing up to 5 km, or when switched off', () => {
    expect([3, 5].map((d) => durability(d, 15, 'M', cfg).credit)).toEqual([1, 1]);
    expect(durability(50, 15, 'M', old)).toEqual({ credit: 1, typical: 1, bonus: 1 });
  });
  it('a typical club runner (Riegel 1.15 from their 5 km) keeps their 5 km age grade, times the bonus', () => {
    for (const [age, sex] of [[15, 'M'], [13, 'F'], [30, 'M']] as const)
      for (const d of [10, 21.1, 42.2, 62]) {
        const ag = (km: number) => standardTime(age, sex, km, cfg) / (1200 * (km / 5) ** 1.15);
        const k = durability(d, age, sex, cfg);
        expect(k.bonus).toBeCloseTo(Math.exp(0.015 * Math.log(d / 5) ** 2), 10);
        expect((ag(d) * k.credit) / ag(5)).toBeCloseTo(k.bonus, 6);
      }
  });
  it('the bonus grows faster the further you go (outsized return): a half ×1.03, a marathon ×1.07', () => {
    const b = [5, 10, 20, 40, 80].map((d) => durability(d, 15, 'M', cfg).bonus);
    const steps = b.slice(1).map((x, i) => x - b[i]); // each doubling of distance
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
    expect(durability(21.1, 15, 'M', cfg).bonus).toBeCloseTo(1.03, 2);
    expect(durability(42.2, 15, 'M', cfg).bonus).toBeCloseTo(1.07, 2);
  });
  it('past the marathon the standards slow too, and the typical part follows them; the total is capped', () => {
    const t = [42.2, 62, 100].map((d) => durability(d, 30, 'M', cfg).typical);
    expect(t[1]).toBeLessThan(t[0] * 1.06);
    expect(t.every((x) => x >= 1)).toBe(true);
    const c = cloneConfig(cfg);
    c.end.durability.maxCredit = 1.1;
    expect(durability(42.2, 15, 'M', c).credit).toBe(1.1);
  });
  it('vertical is nothing up to 150 m, then grows with each doubling of the climb, to its cap', () => {
    expect(verticalCredit(150, cfg)).toBe(1);
    const v = [300, 600, 1200, 2400].map((m) => verticalCredit(m, cfg));
    const steps = v.slice(1).map((x, i) => x - v[i]);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
    expect(verticalCredit(1e9, cfg)).toBe(cfg.clb.vertical.maxCredit);
    expect(verticalCredit(2000, old)).toBe(1);
  });
  it("a climb's effort is its km plus 0.8 km per 100 m: the VK record (1,000 m in 1.9 km, 29:42) age-grades about 88%", () => {
    expect(climbEffortKm(1.9, 1000, cfg)).toBeCloseTo(9.9, 10);
    const ag = standardTime(30, 'M', 9.9, cfg) / (29 * 60 + 42);
    expect(ag).toBeGreaterThan(0.85);
    expect(ag).toBeLessThan(0.92);
  });
});

describe('END rises with distance for a typical runner, without topping out', () => {
  const races: [number, number][] = [
    [5, 0],
    [10, 300],
    [20, 500],
    [30, 1000],
    [42, 2000],
    [50, 2500],
    [60, 3000],
  ];
  const endScores = (fade: number, config: Config = cfg) => races.map(([km, m]) => scoreFor(score(fader(km, m, fade), config), 'END') as number);
  it('under the old rules, going long lowered the score (END never moved for a long race)', () => {
    const s = endScores(1.15, old).slice(0, 4); // 5 km to 30 km
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeLessThanOrEqual(s[i - 1]);
    expect(s[3]).toBeLessThan(s[0] - 8);
  });
  it('now a typical runner earns more END with each longer race, and does not reach 99', () => {
    const s = endScores(1.15);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThanOrEqual(s[i - 1]);
    expect(s[s.length - 1] - s[0]).toBeGreaterThanOrEqual(8);
    expect(Math.max(...s)).toBeLessThan(95);
  });
  it('a runner who slows more than typical is not marked down for going long', () => {
    const s = endScores(1.18);
    expect(Math.min(...s)).toBeGreaterThanOrEqual(s[0] - 1);
  });
  it('a runner who holds pace better than typical rises fastest, and can reach 99 on an ultra', () => {
    const s = endScores(1.12);
    expect(s[4]).toBeGreaterThan(endScores(1.15)[4]);
    expect(s[s.length - 1]).toBe(99);
  });
  it('RACE and SPD keep the plain Run Score; END has its own with the working', () => {
    const ps = score(run(30, 1000, h(3, 30)));
    expect(ps.feeds).toEqual(expect.arrayContaining(['RACE', 'END', 'CLB']));
    expect(scoreFor(ps, 'RACE')).toBe(ps.score);
    expect(ps.byStat?.END?.score).toBeGreaterThan(ps.score as number);
    expect(ps.byStat?.END?.working).toMatchObject({ ageGrade: ps.ageGrade, vertical: 1 });
    expect(ps.byStat!.END!.working.durability).toBeCloseTo(durability(40, ps.age, 'M', cfg).credit, 10);
    expect(freshFor(ps, 'END')).toBe(ps.byStat?.END?.fresh);
  });
  it('a flat 5 km has no credit and no byStat', () => {
    expect(score(run(5, 0, 1200, { kind: 'parkrun' })).byStat).toBeUndefined();
  });
  it('the END stat on the card takes the long race over the parkrun', () => {
    const perfs = [run(5, 0, 1200, { kind: 'parkrun' }), run(30, 1000, h(3, 30))];
    const r = computeAthleteRatings({ athlete: ren, perfs, lookup, config: cfg, asOf: AS_OF, streakActiveOrFrozen: false });
    const before = computeAthleteRatings({ athlete: ren, perfs, lookup, config: old, asOf: AS_OF, streakActiveOrFrozen: false });
    expect(r.stats.END.value).toBeGreaterThan(before.stats.END.value as number);
    expect(r.stats.END.basis?.perfIds).toEqual([perfs[1].id]);
  });
  it('an elite performance still tops out at 99', () => {
    // Zegama (42 km, 2,736 m) in 3:36:40, a men's open winner.
    const ps = score(run(42, 2736, h(3, 36) + 40), cfg, ath(30, 'M'));
    expect(scoreFor(ps, 'END')).toBe(99);
    expect(scoreFor(ps, 'CLB')).toBe(99);
  });
});

describe('CLB', () => {
  it('a big mountain race feeds CLB even under 50 m/km (500 m and 20 m/km)', () => {
    const ps = score(run(50, 2000, h(7, 45)));
    expect(ps.feeds).toContain('CLB');
    expect(score(run(50, 2000, h(7, 45)), old).feeds).not.toContain('CLB');
    // 20 km with 300 m (15 m/km) is not a hill run.
    expect(score(run(20, 300, h(1, 50))).feeds).not.toContain('CLB');
  });
  it('the steep rule is unchanged: 150 m at 50 m/km', () => {
    const ctx = resolveContext(run(3, 150, 1200), lookup);
    expect(isHillRun(ctx, cfg)).toBe(true);
    expect(isHillRun(ctx, old)).toBe(true);
  });
  it('CLB carries the vertical credit on top of durability, so it rises with the climb', () => {
    const a = score(run(30, 1000, h(3, 30)));
    const b = score(run(30, 1500, h(4, 10)));
    expect(a.byStat?.CLB?.working.vertical).toBeCloseTo(verticalCredit(1000, cfg), 10);
    expect(a.byStat?.CLB?.working.durability).toBeCloseTo(a.byStat?.END?.working.durability as number, 10);
    expect(b.byStat!.CLB!.working.vertical).toBeGreaterThan(a.byStat!.CLB!.working.vertical);
    expect(scoreFor(b, 'CLB') as number).toBeLessThan(99);
  });
  it('a climb with no benchmark is age-graded and credited like a hill run', () => {
    const ps = score(run(4, 400, h(0, 40), { kind: 'climb' }));
    expect(ps.feeds).toEqual(['CLB']);
    expect(ps.byStat?.CLB?.working.vertical).toBeCloseTo(verticalCredit(400, cfg), 10);
  });
});

describe('CLB from GPX climbs alone', () => {
  const gpx = (climbing: GpxSummary['climbing']): GpxSummary => ({ points: 2000, distanceKm: 10, climbM: 520, descentM: 520, climbs: [], climbing, flags: [] });
  it('the climbs are scored against the standard for their own effort', () => {
    // 10 km out and back, 500 m up in the first 5 km in 40 min; 55 min in all.
    const p = run(10, 520, h(0, 55), { kind: 'long_run', gpx: gpx({ horizKm: 5, gainM: 500, sec: 2400 }) });
    const ps = score(p);
    expect(ps.feeds).toContain('CLB');
    const w = ps.byStat!.CLB!.working;
    expect(w.split).toMatchObject({ horizKm: 5, gainM: 500, sec: 2400, effortKm: 9 });
    expect(w.ageGrade).toBeCloseTo(w.split!.standardSec / 2400, 10);
    expect(w.split!.standardSec).toBeCloseTo(standardTime(ps.age, 'M', 9, cfg), 6);
    expect(w.climbM).toBe(500);
    expect(w.creditedAgeGrade).toBeCloseTo(w.ageGrade * w.durability * w.vertical, 10);
  });
  it('a faster climb with the same whole-run time scores higher CLB: the climbing is what counts', () => {
    const slow = score(run(10, 520, h(0, 55), { kind: 'long_run', gpx: gpx({ horizKm: 5, gainM: 500, sec: 2700 }) }));
    const fast = score(run(10, 520, h(0, 55), { kind: 'long_run', gpx: gpx({ horizKm: 5, gainM: 500, sec: 2100 }) }));
    expect(scoreFor(fast, 'CLB') as number).toBeGreaterThan(scoreFor(slow, 'CLB') as number);
    expect(fast.score).toBe(slow.score);
  });
  it('too little timed climbing (under 150 m, or no times) falls back to the whole run', () => {
    expect(score(run(10, 520, h(0, 55), { gpx: gpx({ horizKm: 1, gainM: 100, sec: 600 }) })).byStat?.CLB?.working.split).toBeUndefined();
    expect(score(run(10, 520, h(0, 55), { gpx: gpx({ horizKm: 5, gainM: 500 }) })).byStat?.CLB?.working.split).toBeUndefined();
  });
  it('a gentle GPX run with enough timed climbing counts for CLB, under the new rules only', () => {
    const p = run(20, 300, h(1, 50), { kind: 'long_run', gpx: gpx({ horizKm: 4, gainM: 200, sec: 1500 }) });
    expect(score(p).feeds).toContain('CLB');
    expect(score(p, old).feeds).not.toContain('CLB');
  });
});

describe('config versions', () => {
  const stored = (): Config => {
    const c = JSON.parse(JSON.stringify(cfg)) as Config;
    delete (c.end as Partial<Config['end']>).durability;
    delete (c.clb as Partial<Config['clb']>).bigClimb;
    delete (c.clb as Partial<Config['clb']>).vertical;
    delete (c.clb as Partial<Config['clb']>).split;
    return c;
  };
  it('a version stored before Dec 2026 reads with the credits off, so its ratings reproduce', () => {
    const v = withDefaults(stored());
    expect([v.end.durability.enabled, v.clb.bigClimb.enabled, v.clb.vertical.enabled, v.clb.split.enabled]).toEqual([false, false, false, false]);
    const p = run(30, 1000, h(3, 30));
    expect(score(p, v).score).toBe(score(p, old).score);
    expect(score(p, v).byStat).toBeUndefined();
  });
  it('the migration switches them on once, in a new version', () => {
    const v1 = stored();
    const v2 = progressiveMigration([v1], '2026-12-03T00:00:00.000Z')!;
    expect(v2).toMatchObject({ version: v1.version + 1, migration: PROGRESSIVE_MIGRATION });
    expect(currentConfig([v1, v2]).end.durability).toEqual(cfg.end.durability);
    expect(currentConfig([v1, v2]).clb.vertical).toEqual(cfg.clb.vertical);
    expect(progressiveMigration([v1, v2], '2026-12-04T00:00:00.000Z')).toBeUndefined();
  });
  it('a store that started with the credits, or switched them off by hand since, is left alone', () => {
    expect(progressiveMigration([cfg], '2026-12-03T00:00:00.000Z')).toBeUndefined();
    const off = { ...cloneConfig(cfg), version: cfg.version + 1 };
    off.end.durability.enabled = false;
    expect(progressiveMigration([cfg, off], '2026-12-03T00:00:00.000Z')).toBeUndefined();
  });
  it('still runs after another migration in the same load copied the off switch into its version', () => {
    const v1 = stored();
    const v2 = { ...withDefaults(v1), version: v1.version + 1 }; // what an earlier one-off writes
    expect(v2.end.durability.enabled).toBe(false);
    expect(progressiveMigration([v1, v2], '2026-12-03T00:00:00.000Z')).toBeDefined();
  });
});
