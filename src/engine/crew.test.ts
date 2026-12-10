// Crew: following, the feed, the crew board, weeks together, nudges and cheers. Fictional demo squad only.
import { describe, expect, it } from 'vitest';
import { buildDemoData } from '../demo/demoData';
import { emptySnapshot } from '../store/Store';
import { DEFAULT_CONFIG } from './config';
import { deriveAll } from './derive';
import { addWeeks, isoWeek } from './dates';
import { canNudge, CHEERS, cheerCounts, cheerId, CREW_LIMITS, crewBoard, crewFeed, DEFAULT_CREW_PREFS, isCheerKind, isNudgeKind, liveFollows, NUDGES, nudgeId, togetherWeeks, toggleFollow, toggleMute } from './crew';
import type { AthleteDerived } from './derive';
import type { StreakWeek } from './types';

const TODAY = '2026-11-19'; // Thursday
const snap = { ...emptySnapshot(), ...buildDemoData(TODAY), configs: [DEFAULT_CONFIG] };
const derived = deriveAll(snap, TODAY, DEFAULT_CONFIG);
const all = [...derived.athletes.values()].filter((d) => d.athlete.active && !d.athlete.hiddenOnline);
const week = isoWeek(TODAY);
const stateNow = (d: AthleteDerived) => d.streak.weeks.find((w) => w.week === week)?.state;
const open = all.find((d) => stateNow(d) === 'current')!;
const kept = all.find((d) => stateNow(d) === 'counted')!;
const [a, b, c] = all;

describe('following and muting', () => {
  it('follows and unfollows; never yourself, never an unknown card, never past the limit', () => {
    let p = toggleFollow(DEFAULT_CREW_PREFS, a.athlete.id, b.athlete.id, derived);
    expect(p.follows).toEqual([b.athlete.id]);
    expect(toggleFollow(p, a.athlete.id, a.athlete.id, derived)).toBe(p);
    expect(toggleFollow(p, a.athlete.id, 'no-such-card', derived)).toBe(p);
    p = toggleFollow(p, a.athlete.id, b.athlete.id, derived);
    expect(p.follows).toEqual([]);
    const full = { ...DEFAULT_CREW_PREFS, follows: Array.from({ length: CREW_LIMITS.follows }, (_, i) => `x${i}`) };
    expect(toggleFollow(full, a.athlete.id, b.athlete.id, derived)).toBe(full);
  });
  it('muting unfollows; following again unmutes', () => {
    let p = toggleFollow(DEFAULT_CREW_PREFS, a.athlete.id, b.athlete.id, derived);
    p = toggleMute(p, b.athlete.id);
    expect(p).toMatchObject({ follows: [], muted: [b.athlete.id] });
    p = toggleFollow(p, a.athlete.id, b.athlete.id, derived);
    expect(p).toMatchObject({ follows: [b.athlete.id], muted: [] });
  });
  it('a runner who leaves or is hidden drops out of the crew quietly', () => {
    const s2 = { ...snap, athletes: snap.athletes.map((x) => (x.id === b.athlete.id ? { ...x, hiddenOnline: true } : x)) };
    const d2 = deriveAll(s2, TODAY, DEFAULT_CONFIG);
    expect(liveFollows({ ...DEFAULT_CREW_PREFS, follows: [b.athlete.id, c.athlete.id] }, d2)).toEqual([c.athlete.id]);
  });
});

describe('the crew feed', () => {
  const ids = all.map((d) => d.athlete.id);
  const feed = crewFeed(derived, ids, TODAY, DEFAULT_CONFIG, 60);
  it('PBs, stat rises, badges and streak milestones from the last weeks, newest first', () => {
    expect(feed.length).toBeGreaterThan(0);
    for (let i = 1; i < feed.length; i++) expect(feed[i - 1].date >= feed[i].date).toBe(true);
    expect(new Set(feed.map((x) => x.id)).size).toBe(feed.length);
    expect(feed.every((x) => x.date <= TODAY)).toBe(true);
    expect(feed.some((x) => x.kind === 'pb' || x.kind === 'stat')).toBe(true);
  });
  it('only the runners asked for, only within the window', () => {
    const one = crewFeed(derived, [a.athlete.id], TODAY, DEFAULT_CONFIG, 60);
    expect(one.every((x) => x.athleteId === a.athlete.id)).toBe(true);
    expect(crewFeed(derived, ids, TODAY, DEFAULT_CONFIG, 0)).toEqual([]);
  });
  it('names follow each runner’s display setting (an alias stays an alias)', () => {
    const s2 = { ...snap, athletes: snap.athletes.map((x) => (x.id === a.athlete.id ? { ...x, displayMode: 'alias' as const, publicAlias: 'Rocket' } : x)) };
    const d2 = deriveAll(s2, TODAY, DEFAULT_CONFIG);
    const f = crewFeed(d2, [a.athlete.id], TODAY, DEFAULT_CONFIG, 60);
    expect(f.every((x) => x.name === 'Rocket' && !x.text.includes(a.athlete.givenName))).toBe(true);
  });
});

describe('the crew board and weeks together', () => {
  it('me first among equals; who has kept this week first; an open week can be nudged, mine cannot', () => {
    const rows = crewBoard(derived, open.athlete.id, [kept.athlete.id], TODAY);
    expect(rows.map((r) => r.athleteId)).toEqual([kept.athlete.id, open.athlete.id]);
    expect(rows.find((r) => r.me)).toMatchObject({ athleteId: open.athlete.id, nudgeable: false, together: undefined });
    expect(rows.find((r) => !r.me)!.nudgeable).toBe(false); // kept: nothing to nudge
    const other = all.find((d) => d !== open && stateNow(d) === 'current');
    if (other) expect(crewBoard(derived, kept.athlete.id, [other.athlete.id], TODAY).find((r) => !r.me)!.nudgeable).toBe(true);
  });
  it('weeks together count weeks both kept, held by holidays, ended by a week either missed', () => {
    const mk = (states: StreakWeek['state'][]): AthleteDerived => {
      const weeks = states.map((state, i) => ({ week: addWeeks(week, i - states.length + 1), state, holidayBonus: false }));
      return { ...a, streak: { ...a.streak, weeks } };
    };
    // Oldest first; the last entry is this week.
    expect(togetherWeeks(mk(['counted', 'counted', 'counted', 'current']), mk(['counted', 'counted', 'counted', 'current']), TODAY)).toBe(3);
    expect(togetherWeeks(mk(['counted', 'counted', 'counted', 'counted']), mk(['counted', 'counted', 'counted', 'counted']), TODAY)).toBe(4);
    expect(togetherWeeks(mk(['counted', 'holiday', 'counted', 'current']), mk(['counted', 'counted', 'counted', 'current']), TODAY)).toBe(2);
    expect(togetherWeeks(mk(['counted', 'missed', 'counted', 'current']), mk(['counted', 'counted', 'counted', 'current']), TODAY)).toBe(1);
  });
  it('nudges only to someone else whose week is still open', () => {
    expect(canNudge(derived, kept.athlete.id, open.athlete.id, TODAY)).toBe(true);
    expect(canNudge(derived, open.athlete.id, kept.athlete.id, TODAY)).toBe(false);
    expect(canNudge(derived, open.athlete.id, open.athlete.id, TODAY)).toBe(false);
    expect(canNudge(derived, undefined, open.athlete.id, TODAY)).toBe(false);
  });
});

describe('cheers and nudges are presets', () => {
  it('fixed lists with no free text; ids give one cheer per result and one nudge per pair per week', () => {
    expect(CHEERS.map((x) => x.key)).toEqual(['fire', 'clap', 'goat', 'strong', 'congrats']);
    expect(NUDGES.length).toBe(3);
    expect(isCheerKind('fire') && !isCheerKind('you are slow')).toBe(true);
    expect(isNudgeKind('one-run') && !isNudgeKind('hi')).toBe(true);
    expect(cheerId('a1', 'p9')).toBe('a1_p9');
    expect(nudgeId('a1', 'b2', '2026-W47')).toBe('a1_b2_2026-W47');
  });
  it('counts cheers on a result, most first, leaving muted runners out', () => {
    const cheers = [
      { kind: 'fire' as const, perfId: 'p1', from: 'x' },
      { kind: 'fire' as const, perfId: 'p1', from: 'y' },
      { kind: 'clap' as const, perfId: 'p1', from: 'z' },
      { kind: 'clap' as const, perfId: 'p2', from: 'x' },
    ];
    expect(cheerCounts(cheers, 'p1')).toEqual([
      { kind: 'fire', emoji: '🔥', n: 2 },
      { kind: 'clap', emoji: '👏', n: 1 },
    ]);
    expect(cheerCounts(cheers, 'p1', ['z'])).toEqual([{ kind: 'fire', emoji: '🔥', n: 2 }]);
  });
});
