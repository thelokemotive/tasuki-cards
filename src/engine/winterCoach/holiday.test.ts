// Holiday Coach: breaks from the season calendar, the weekly plan and the run-near-you links.
import { describe, expect, it } from 'vitest';
import { WHITE_DEFAULTS } from '../config';
import { holidayBlocks, holidayNow, holidayPlan, runNearLinks, runSafety } from './holiday';

const season = WHITE_DEFAULTS.season;

describe('holiday breaks', () => {
  it('groups the holiday weeks into Christmas, February half-term and Easter', () => {
    const b = holidayBlocks(season);
    expect(b.map((x) => [x.start, x.end, x.weeks.length])).toEqual([
      ['2026-12-14', '2027-01-10', 4],
      ['2027-02-15', '2027-02-28', 2],
      ['2027-04-05', '2027-04-11', 1],
    ]);
  });

  it('shows the plan a week before the break, numbers the weeks, and hides it in term', () => {
    expect(holidayNow(season, '2026-12-06')).toBeUndefined();
    expect(holidayNow(season, '2026-12-11')?.weekIndex).toBe(0);
    expect(holidayNow(season, '2026-12-14')?.weekIndex).toBe(1);
    expect(holidayNow(season, '2027-01-03')?.weekIndex).toBe(3);
    expect(holidayNow(season, '2027-01-10')?.weekIndex).toBe(4);
    expect(holidayNow(season, '2027-01-20')).toBeUndefined();
    expect(holidayNow(season, '2027-02-10')?.block.start).toBe('2027-02-15');
  });
});

describe('holiday plan', () => {
  it('Christmas: settle, explore, Hakone (2–3 Jan), back to the snow', () => {
    const plan = holidayPlan(holidayBlocks(season)[0], false);
    expect(plan.map((w) => w.theme)).toEqual(['settle', 'explore', 'hakone', 'return']);
    expect(plan.every((w) => /2 /.test(w.target))).toBe(true);
  });

  it('younger runners are told to run with an adult; older ones are not', () => {
    const young = holidayPlan(holidayBlocks(season)[0], true);
    expect(young[1].points.join(' ')).toMatch(/with a parent or another adult/);
    expect(holidayPlan(holidayBlocks(season)[0], false)[1].points.join(' ')).not.toMatch(/with a parent/);
    expect(runSafety(true)[0]).toMatch(/Not on your own/);
  });

  it('a one-week break gets a single short-break week', () => {
    expect(holidayPlan(holidayBlocks(season)[2], false).map((w) => w.theme)).toEqual(['only']);
  });
});

describe('run near you', () => {
  it('builds search links for the typed place, encoded, and "near me" when it is empty', () => {
    const l = runNearLinks('  Kowloon,  Hong Kong ');
    expect(l.map((x) => x.id)).toEqual(['parkrun', 'park', 'track', 'club']);
    expect(l[0].url).toBe('https://www.google.com/maps/search/parkrun%20near%20Kowloon%2C%20Hong%20Kong');
    expect(runNearLinks('')[0].url).toBe('https://www.google.com/maps/search/parkrun%20near%20me');
    expect(runNearLinks('東京')[1].url).toContain(encodeURIComponent('東京'));
  });
});
