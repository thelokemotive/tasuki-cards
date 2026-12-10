import { describe, expect, it } from 'vitest';
import type { Athlete, Performance } from '../types';
import { CLIMB_LADDER, epicTitle, featsFor, KM_LADDER, nextRung, schoolYearStart, totalsSince } from './feats';

const perf = (id: string, date: string, x: Partial<Performance>): Performance => ({ id, athleteId: 'a1', date, kind: 'treadmill', verified: true, source: 'form', rawInput: '', history: [], ...x }) as Performance;

describe('Bonkers Feats', () => {
  it('gives every runner the same silly title every time, from their public first name', () => {
    const a = { id: 'ath-123', givenName: 'Bertie', familyName: 'Testwood', preferredName: 'Bertie', displayMode: 'first' } as unknown as Athlete;
    const t = epicTitle(a);
    expect(t).toMatch(/^Bertie the [A-Z][\w-]+ [A-Z][\w ]+$/);
    expect(epicTitle(a)).toBe(t);
    expect(t).not.toContain('Testwood');
  });

  it('counts from 1 September', () => {
    expect(schoolYearStart('2027-01-12')).toBe('2026-09-01');
    expect(schoolYearStart('2026-09-01')).toBe('2026-09-01');
    expect(schoolYearStart('2026-08-31')).toBe('2025-09-01');
  });

  it('passes rungs of climb and distance, dated by the result that passed them, positive only', () => {
    const perfs = [
      perf('p0', '2026-08-20', { distanceKm: 50, climbM: 5000 }), // last school year: not counted
      perf('p1', '2026-12-01', { distanceKm: 3, climbM: 60 }),
      perf('p2', '2026-12-03', { distanceKm: 3, climbM: 300 }), // passes 79, 100 and 333 (360): only 333 is news; 6 km passes 5 km; 300 m in one go
      perf('p3', '2026-12-05', { kind: 'gym_session', gym: { card: 'R', hurt: false, holiday: false, km: 5, climbM: 10 } }),
      perf('p4', '2026-12-06', { distanceKm: 30, climbM: 0, deleted: true }),
      perf('p5', '2026-12-07', { distanceKm: 30, climbM: 0, verified: false }),
    ];
    const f = featsFor('a1', perfs, '2026-09-01', '2026-12-31');
    expect(f.map((x) => `${x.metric}${x.at}@${x.date}`)).toEqual(['climb333@2026-12-03', 'km5@2026-12-03', 'oneGo300@2026-12-03', 'km10@2026-12-05']);
    expect(new Set(f.map((x) => x.id)).size).toBe(f.length);
    expect(f.every((x) => x.id.length <= 64 && x.id.endsWith('~2026'))).toBe(true);
    expect(f.map((x) => `${x.text} ${x.quip}`).join(' ')).not.toMatch(/miss|lazy|slow|fail|weigh|fat/i);
    expect(totalsSince(perfs, '2026-09-01', '2026-12-31')).toEqual({ km: 11, climb: 370 });
    expect(nextRung({ km: 11, climb: 370 })).toEqual({ metric: 'climb', left: 264, what: 'Tokyo Skytree (634 m)' });
  });

  it('ladders climb in order', () => {
    for (const l of [CLIMB_LADDER, KM_LADDER]) for (let i = 1; i < l.length; i++) expect(l[i].at).toBeGreaterThan(l[i - 1].at);
  });
});
