import { describe, expect, it } from 'vitest';
import { calibrate, climbFromKcal, consoleKcal, gaitFor, DEFAULT_KCAL_MODEL } from './kcal';

describe('climb from treadmill calories', () => {
  it('recovers the climb of an interval session exactly, whatever the order of the hills', () => {
    // 5 × [2 min at 9 km/h, 6%] + 5 × [2 min at 10 km/h, 1%], a running session.
    const seg = (kmh: number, pct: number, min: number) => ({ D: (kmh * 1000 * min) / 60, H: (((kmh * 1000 * min) / 60) * pct) / 100, T: min });
    const segs = [...Array(5)].flatMap(() => [seg(9, 6, 2), seg(10, 1, 2)]);
    const D = segs.reduce((s, x) => s + x.D, 0);
    const H = segs.reduce((s, x) => s + x.H, 0);
    const kcal = Math.round(segs.reduce((s, x) => s + consoleKcal(x.D, x.H, x.T, 'run'), 0));
    const e = climbFromKcal({ kcal, distanceKm: Math.round(D) / 1000, timeSec: 20 * 60 });
    expect(e.gait).toBe('run');
    expect(Math.abs(e.climbM - H)).toBeLessThan(4);
    expect(e.lowM).toBeLessThanOrEqual(e.climbM);
    expect(e.highM).toBeGreaterThanOrEqual(e.climbM);
    expect(e.flags).toEqual([]);
  });
  it('an incline walk', () => {
    const kcal = Math.round(consoleKcal(2000, 200, 24, 'walk'));
    const e = climbFromKcal({ kcal, distanceKm: 2, timeSec: 24 * 60 });
    expect(e.gait).toBe('walk');
    expect(e.climbM).toBeGreaterThan(197);
    expect(e.climbM).toBeLessThan(203);
    expect(e.gradePct).toBeCloseTo(10, 0);
  });
  it('a walk–jog mix gives an honest range', () => {
    const e = climbFromKcal({ kcal: 190, distanceKm: 2.8, timeSec: 24 * 60 });
    expect(e.gait).toBe('mix');
    expect(e.highM).toBeGreaterThan(e.lowM);
  });
  it('flags calories a typed-in weight would give', () => {
    const kcal = Math.round(consoleKcal(3000, 0, 18, 'run', { ...DEFAULT_KCAL_MODEL, kg: 140 }));
    expect(climbFromKcal({ kcal, distanceKm: 3, timeSec: 18 * 60, maxInclinePct: 15 }).flags.join()).toMatch(/Quick Start/);
  });
  it('flat and too few calories', () => {
    const e = climbFromKcal({ kcal: 100, distanceKm: 3, timeSec: 18 * 60 });
    expect(e.climbM).toBe(0);
    expect(e.flags.join()).toMatch(/Fewer calories/);
  });
  it('gait from speed', () => {
    expect([gaitFor(5), gaitFor(7), gaitFor(10)]).toEqual(['walk', 'mix', 'run']);
  });
  it('calibrates a console that assumes 68 kg and a steeper climb term', () => {
    const truth = { kg: 68, gross: true, climbFactor: 1.2 };
    const flat = { kcal: consoleKcal(2000, 0, 12, 'run', truth), distanceKm: 2, timeSec: 720, gait: 'run' as const };
    const hill = { kcal: consoleKcal(2000, 100, 14, 'run', truth), distanceKm: 2, timeSec: 840, inclinePct: 5, gait: 'run' as const };
    const m = calibrate(flat, hill);
    expect(m.kg).toBeCloseTo(68, 0);
    expect(m.climbFactor).toBeCloseTo(1.2, 1);
    const e = climbFromKcal({ kcal: Math.round(consoleKcal(3000, 150, 20, 'run', truth)), distanceKm: 3, timeSec: 1200, model: m });
    expect(Math.abs(e.climbM - 150)).toBeLessThan(4);
  });
});
