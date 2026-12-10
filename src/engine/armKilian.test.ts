// ARM on the Kilian scale (Dec 2026): 99 means level 5 on every plate (Kilian Jornet armour), the weakest plate
// counts extra, the curve makes each level up worth more, the calf levels move up, and old config versions
// reproduce old ratings. Fictional athletes only.
import { describe, expect, it } from 'vitest';
import type { Athlete, Performance } from '../types';
import { ARM_KILIAN_MIGRATION, armKilianMigration, cloneConfig, currentConfig, DEFAULT_CONFIG, kilianRules, preKilianRules, progressiveMigration, withDefaults, type Config } from './config';
import { armLevelsFromTest, armTestDetail } from './arm';
import { armScoreSpread } from './armReview';
import { armHowWorkedOut } from './armGuide';
import { computeAvatarUnlocks } from './avatarUnlocks';
import { makeLookup } from './perf';
import { armEffectiveLevel, armScoreClamped } from './scoring';
import { computeAthleteRatings } from './stats';

const cfg = DEFAULT_CONFIG;
const nov = preKilianRules(cfg);
const lookup = makeLookup([], []);
const arm = (a: number, c: number, t: number) => armScoreClamped({ ankle: a, calf: c, control: t }, cfg);

const kit: Athlete = {
  id: 'a-kit',
  givenName: 'Kit',
  familyName: 'Fictional',
  preferredName: 'Kit',
  aliases: [],
  sex: 'M',
  yearGroup: 'Y10',
  yearGroupYear: 2026,
  displayMode: 'full',
  absoluteBoardOptOut: false,
  avatar: { seed: 1, skinTone: 0, hairStyle: 0, hairColour: 0, kitColour: 'academy-navy', accessory: 'none' },
  active: true,
};
const test = (left: { ankleCm: number; calfReps: number; throne: number }, right = left): Performance => ({
  id: `p-${JSON.stringify(left)}`,
  athleteId: 'a-kit',
  date: '2026-11-19',
  kind: 'arm',
  arm: { left, right },
  verified: true,
  source: 'paste',
  rawInput: '',
  history: [],
});
const rate = (perfs: Performance[], config: Config = cfg) => computeAthleteRatings({ athlete: kit, perfs, lookup, config, asOf: '2026-12-01', streakActiveOrFrozen: false });

describe('the Kilian scale', () => {
  it('all L1 → 40, L2 → 46, L3 → 59, L4 → 77, and only L5 on every plate → 99', () => {
    expect([1, 2, 3, 4, 5].map((l) => arm(l, l, l))).toEqual([40, 46, 59, 77, 99]);
    expect(arm(5, 5, 4)).toBeLessThan(90);
    expect(arm(4, 5, 5)).toBeLessThan(95);
  });
  it('the linear scale gave all L3 = 70 and all L4 = 84: pupils topped out', () => {
    expect([3, 4].map((l) => armScoreClamped({ ankle: l, calf: l, control: l }, nov))).toEqual([70, 84]);
  });
  it('raising any plate never lowers ARM', () => {
    for (let a = 1; a <= 5; a++)
      for (let c = 1; c <= 5; c++)
        for (let t = 1; t <= 5; t++) {
          if (a < 5) expect(arm(a + 1, c, t)).toBeGreaterThanOrEqual(arm(a, c, t));
          if (c < 5) expect(arm(a, c + 1, t)).toBeGreaterThanOrEqual(arm(a, c, t));
          if (t < 5) expect(arm(a, c, t + 1)).toBeGreaterThanOrEqual(arm(a, c, t));
        }
  });
  it('the weakest plate counts extra: 5 · 5 · 2 is below 4 · 4 · 4, though the levels add up to more', () => {
    expect(arm(5, 5, 2)).toBeLessThan(arm(4, 4, 4));
    expect(armEffectiveLevel({ ankle: 5, calf: 5, control: 2 }, cfg)).toBeCloseTo((5 + 2 * 5 + 2 * 2 + 2) / 6, 10);
  });
  it('calf and control count double, ankle once', () => {
    expect(arm(2, 4, 3)).toBeGreaterThan(arm(4, 2, 3));
    expect(arm(3, 2, 4)).toBe(arm(3, 4, 2)); // control and calf weigh the same
  });
  it('each level up is worth more than the one before (the curve)', () => {
    const all = [1, 2, 3, 4, 5].map((l) => arm(l, l, l));
    const steps = all.slice(1).map((x, i) => x - all[i]);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
  });
  it('with curve 1 and equal weights and no weakest weight, it is the linear scale', () => {
    const c = cloneConfig(cfg);
    c.arm.kilian = { weights: [1, 1, 1], weakestWeight: 0, curve: 1 };
    for (const [a, b, t] of [[1, 1, 1], [2, 3, 4], [5, 5, 5], [3, 5, 1]] as const) expect(armScoreClamped({ ankle: a, calf: b, control: t }, c)).toBe(armScoreClamped({ ankle: a, calf: b, control: t }, nov));
  });
});

describe('calf levels and the Wall', () => {
  it('L1 ≥ 20, L2 ≥ 35, L3 ≥ 50, L4 ≥ 75, L5 ≥ 100 reps', () => {
    expect([19, 20, 35, 50, 75, 100].map((calfReps) => armLevelsFromTest({ calfReps }, cfg).calf)).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('counted up to 150', () => {
    expect(armTestDetail({ left: { calfReps: 300 }, right: { calfReps: 200 } }, cfg).calf).toMatchObject({ value: 200, counted: 150, capped: true });
  });
});

describe('ratings, wording and the guide', () => {
  it('a strong all-round pupil sits in the 70s, not the 90s', () => {
    // Ankle 12 cm (L4), calf 80 (L4), Throne T4 on both legs.
    const r = rate([test({ ankleCm: 12, calfReps: 80, throne: 4 })]);
    expect(r.arm).toMatchObject({ ankle: 4, calf: 4, control: 4 });
    expect(r.stats.ARM.value).toBe(77);
    expect(rate([test({ ankleCm: 12, calfReps: 80, throne: 4 })], nov).stats.ARM.value).toBe(89); // calf 80 was L5
  });
  it('the guide explains the curve and shows example plate sets', () => {
    const how = armHowWorkedOut(cfg);
    expect(how.lookup.map((x) => `${x.label}→${x.arm}`)).toContain('A3 · C3 · T3→59');
    expect(how.lookup.at(-1)).toMatchObject({ label: 'A5 · C5 · T5', arm: 99 });
    expect(how.lines.join(' ')).toMatch(/Kilian Jornet/);
    expect(how.lines.join(' ')).toContain('level 3 → 59, level 4 → 77');
  });
  it('the avatar keeps its meaning: guards at all level 3, glow at all level 4', () => {
    const noStreak = { athleteId: 'a-kit', currentStreak: 0, bestStreak: 0, status: 'none', holidayBonusFlames: 0, weeks: [] } as const;
    const u = (perfs: Performance[], config: Config) => computeAvatarUnlocks(rate(perfs, config), { ...noStreak, weeks: [] }, [], config);
    const l3 = [test({ ankleCm: 10, calfReps: 50, throne: 3 })];
    expect(u(l3, cfg).ankleGuards).toBe(true);
    expect(u(l3, cfg).armourGlow).toBe(false);
    expect(u([test({ ankleCm: 12, calfReps: 75, throne: 4 })], cfg).armourGlow).toBe(true);
  });
  it('the score spread counts bands, 80+ and 99', () => {
    const s = armScoreSpread([40, 46, 59, 77, 84, 99, 99]);
    expect(s.bands.map((b) => b.count)).toEqual([2, 1, 0, 1, 1, 0, 2]);
    expect(s).toMatchObject({ scored: 7, median: 77, top: 99, over80: 3, at99: 2 });
    expect(armScoreSpread([])).toMatchObject({ scored: 0, median: undefined });
  });
});

describe('config versions', () => {
  /** A version stored on 19 Nov: no scale key, the Nov calf scale and avatar thresholds. */
  const stored = (): Config => {
    const c = JSON.parse(JSON.stringify(nov)) as Config;
    delete (c.arm as Partial<Config['arm']>).scale;
    delete (c.arm as Partial<Config['arm']>).kilian;
    return c;
  };
  it('a version stored before Dec 2026 reads as the linear scale, so its ARM reproduces', () => {
    const v = withDefaults(stored());
    expect(v.arm.scale).toBe('linear');
    const p = [test({ ankleCm: 12, calfReps: 80, throne: 4 })];
    expect(rate(p, v).stats.ARM.value).toBe(rate(p, nov).stats.ARM.value);
  });
  it('the migration moves to the Kilian scale once, with the new calf levels and avatar thresholds', () => {
    const v1 = stored();
    const v2 = armKilianMigration([v1], '2026-12-03T00:00:00.000Z')!;
    expect(v2).toMatchObject({ version: v1.version + 1, migration: ARM_KILIAN_MIGRATION });
    const cur = currentConfig([v1, v2]);
    expect(cur.arm).toMatchObject({ scale: 'kilian', calfReps: [20, 35, 50, 75, 100], calfRepCap: 150 });
    expect(cur.avatarUnlocks).toMatchObject({ armGuards: 59, armGlow: 77 });
    expect(armKilianMigration([v1, v2], '2026-12-04T00:00:00.000Z')).toBeUndefined();
  });
  it('calf numbers and avatar thresholds edited by hand are kept', () => {
    const v1 = stored();
    v1.arm.calfReps = [18, 30, 45, 60, 80];
    v1.avatarUnlocks.armGlow = 90;
    const v2 = armKilianMigration([v1], '2026-12-03T00:00:00.000Z')!;
    expect(v2.arm).toMatchObject({ scale: 'kilian', calfReps: [18, 30, 45, 60, 80] });
    expect(v2.avatarUnlocks).toMatchObject({ armGuards: 70, armGlow: 90 });
  });
  it('a store that started on the Kilian scale, or went back to linear by hand, is left alone', () => {
    expect(armKilianMigration([cfg], '2026-12-03T00:00:00.000Z')).toBeUndefined();
    const back = { ...cloneConfig(cfg), version: cfg.version + 1 };
    back.arm.scale = 'linear';
    expect(armKilianMigration([cfg, back], '2026-12-03T00:00:00.000Z')).toBeUndefined();
  });
  it('runs in the same load after the END/CLB migration, which copies the linear scale into its version', () => {
    const v1 = stored();
    delete (v1.end as Partial<Config['end']>).durability;
    const v2 = progressiveMigration([v1], '2026-12-03T00:00:00.000Z')!;
    expect(v2.arm.scale).toBe('linear');
    const v3 = armKilianMigration([v1, v2], '2026-12-03T00:00:00.000Z')!;
    expect(v3).toMatchObject({ version: v2.version + 1, arm: { scale: 'kilian' } });
    expect(currentConfig([v1, v2, v3]).end.durability.enabled).toBe(true);
  });
  it('kilianRules is what the migration writes', () => {
    expect(kilianRules(nov).arm).toMatchObject({ scale: 'kilian', calfReps: cfg.arm.calfReps, calfRepCap: cfg.arm.calfRepCap });
  });
});
