// Knee care: no hops, jumps or running anywhere in what the coach suggests, and the holiday-with-a-gym route.
// Fictional runner only.
import { describe, expect, it } from 'vitest';
import { KNEE_CARE_SKIP, WORKOUTS, kneeSafe, type Workout } from './library';
import { suggest, type DoneSession, type PlanInput } from './plan';
import { compileSession, treadmillSegments } from './session';

const base = (extra: Partial<PlanInput> = {}): PlanInput => ({
  athlete: { yearGroup: 'Y12', sex: 'M' },
  maturity: 'post',
  sport: 'none',
  today: '2026-12-21',
  done: [],
  bodyweightOnly: false,
  holiday: false,
  weeklyTarget: 2,
  weeklyCap: 3,
  kneeCare: true,
  ...extra,
});

const IMPACT = ['pogo', 'snap-down', 'skater'];
const items = (w: Workout) => w.blocks.flatMap((b) => [...b.gym, ...(b.bodyweight ?? [])]);
const runs = (w: Workout) => items(w).some((i) => i.ex === 'treadmill' && /\bjog|\brun\b|running/i.test(i.text ?? ''));

describe('Knee care', () => {
  it('takes every hop, jump and run out of every card it can offer', () => {
    for (const w of WORKOUTS.filter((x) => !KNEE_CARE_SKIP.has(x.id) && (x.card !== 'E' || x.kneeOnly))) {
      const k = kneeSafe(w);
      expect(items(k).some((i) => IMPACT.includes(i.ex)), k.id).toBe(false);
      expect(runs(k), k.id).toBe(false);
      expect(k.warmUp?.join(' ') ?? '').not.toMatch(/pogo|hop|jog/i);
    }
  });

  it('suggests only knee-safe cards, across a run of weeks and readiness states', () => {
    const done: DoneSession[] = [];
    for (let day = 0; day < 28; day++) {
      const today = `2026-12-${String(14 + (day % 17)).padStart(2, '0')}`;
      for (const readiness of [undefined, { sleptWell: false, soreness: 4, exams: false }]) {
        const s = suggest(base({ today, done, readiness }));
        for (const w of [s.workout, ...s.alternatives].filter((x): x is Workout => !!x)) {
          expect(items(w).some((i) => IMPACT.includes(i.ex)), w.id).toBe(false);
          expect(runs(w), w.id).toBe(false);
          expect(KNEE_CARE_SKIP.has(w.id)).toBe(false);
          if (w.card === 'E') expect(w.kneeOnly).toBe(true);
        }
      }
    }
    const e = suggest(base({ done: [{ date: '2026-12-21', card: 'A', workout: 'A-engine' }].map((d) => ({ ...d, date: '2026-12-22' }) as DoneSession), today: '2026-12-23' }));
    expect(e.workout?.card).toBe('E');
    expect(e.workout?.kneeOnly).toBe(true);
    expect(e.why.join(' ')).toMatch(/24-hour rule/);
  });

  it('is off by default: nobody else sees the Knee care Engine cards', () => {
    for (let d = 14; d < 28; d++) {
      const s = suggest(base({ kneeCare: false, today: `2026-12-${d}` }));
      for (const w of [s.workout, ...s.alternatives]) expect(w?.kneeOnly).toBeFalsy();
    }
  });

  it('a holiday runner with a gym gets gym cards; without one, the home card', () => {
    expect(suggest(base({ holiday: true })).workout?.card).toBe('H');
    const gym = suggest(base({ holiday: false, done: [{ date: '2026-12-19', card: 'A', workout: 'A-engine' }] }));
    expect(gym.workout?.id).toMatch(/^E-hike/);
  });

  it('the hike cards time cleanly in Play Mode', () => {
    for (const id of ['E-hike', 'E-hike-steady']) {
      const w = WORKOUTS.find((x) => x.id === id)!;
      const segs = treadmillSegments(w.blocks[0].gym[0].text!);
      expect(segs, id).toBeDefined();
      const mins = segs!.reduce((a, s) => a + s.seconds, 0) / 60;
      expect(mins).toBe(w.blocks[0].minutes);
      expect(segs!.every((s) => !s.speed || Number(s.speed.split(/[ –]/)[0]) <= 5.5)).toBe(true);
    }
    const steps = compileSession(kneeSafe(WORKOUTS.find((x) => x.id === 'A-engine')!), { level: 2, bodyweight: false, easy: false });
    expect(steps.some((s) => s.ex === 'pogo')).toBe(false);
    expect(steps.some((s) => s.ex === 'wall-sit' && s.seconds)).toBe(true);
  });
});
