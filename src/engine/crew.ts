// Crew (Dec 2026): following runners, a feed of their news, a crew board, weeks run together, preset cheers and
// nudges. Pure: everything here reads the public copy pupils already see (cards, boards, PBs, badges), so the
// feed and the board show nothing new. Cheers and nudges are picked from fixed lists below: there is no free
// text anywhere, so pupils still cannot message each other or comment. Hidden runners are not in the public
// copy, so they can be neither followed nor cheered.
import type { ISODate, ISOWeek } from '../types';
import type { Config } from './config';
import type { AthleteDerived, Derived } from './derive';
import { addWeeks, daysBetween, isoWeek, weekSunday } from './dates';
import { displayName } from './display';
import { trailWeek, type WeekStatus } from './trail';
import type { RatingKey } from './types';
import { epicTitle, type FeatAnim } from './feats';

/** Cheers (Strava's kudos): one tap on a result, one per runner per result. */
export const CHEERS = [
  { key: 'fire', emoji: '🔥', label: 'On fire' },
  { key: 'clap', emoji: '👏', label: 'Well run' },
  { key: 'goat', emoji: '⛰️', label: 'Mountain goat' },
  { key: 'strong', emoji: '💪', label: 'Strong' },
  { key: 'congrats', emoji: '🎉', label: 'Congrats! (pops up on their phone)' },
] as const;
export type CheerKind = (typeof CHEERS)[number]['key'];

/** Nudges (Duolingo's): to a runner whose week is still open, one per runner per week. */
export const NUDGES = [
  { key: 'one-run', emoji: '🔥', text: 'One run this week keeps your trail going. You can do it!' },
  { key: 'with-me', emoji: '🏃', text: 'Come and run with me this week?' },
  { key: 'saturday', emoji: '⛰️', text: 'See you on Saturday?' },
] as const;
export type NudgeKind = (typeof NUDGES)[number]['key'];

/** Most runners one pupil can follow, and mute. Mirrored in firestore.rules. */
export const CREW_LIMITS = { follows: 30, muted: 50 };

export const isCheerKind = (k: unknown): k is CheerKind => CHEERS.some((c) => c.key === k);
export const isNudgeKind = (k: unknown): k is NudgeKind => NUDGES.some((n) => n.key === k);
export const cheerOf = (k: CheerKind) => CHEERS.find((c) => c.key === k)!;
export const nudgeOf = (k: NudgeKind) => NUDGES.find((n) => n.key === k)!;

/** A cheer's document id: one per runner per result. Mirrored in firestore.rules. */
export const cheerId = (from: string, perfId: string) => `${from}_${perfId}`;
/** A nudge's document id: one per pair per week. Mirrored in firestore.rules. */
export const nudgeId = (from: string, to: string, week: ISOWeek) => `${from}_${to}_${week}`;

/** What a pupil keeps about their crew (the `crew/<uid>` document only they can read). */
export interface CrewPrefs {
  follows: string[];
  muted: string[];
  /** Phone: a Monday round-up of the crew's news. */
  news: boolean;
  /** Phone: nudges from the crew (and the app shows them). */
  nudges: boolean;
}
export const DEFAULT_CREW_PREFS: CrewPrefs = { follows: [], muted: [], news: false, nudges: true };

/** Follow or unfollow; never yourself, never past the limit, never a runner not in the copy. */
export function toggleFollow(prefs: CrewPrefs, me: string, id: string, derived: Derived): CrewPrefs {
  if (prefs.follows.includes(id)) return { ...prefs, follows: prefs.follows.filter((x) => x !== id) };
  if (id === me || !derived.athletes.has(id) || prefs.follows.length >= CREW_LIMITS.follows) return prefs;
  return { ...prefs, follows: [...prefs.follows, id], muted: prefs.muted.filter((x) => x !== id) };
}

/** Mute (their cheers and nudges are hidden and never sent to your phone) or unmute. Muting also unfollows. */
export function toggleMute(prefs: CrewPrefs, id: string): CrewPrefs {
  if (prefs.muted.includes(id)) return { ...prefs, muted: prefs.muted.filter((x) => x !== id) };
  if (prefs.muted.length >= CREW_LIMITS.muted) return prefs;
  return { ...prefs, muted: [...prefs.muted, id], follows: prefs.follows.filter((x) => x !== id) };
}

/** Runners still followed and still in the copy (a runner who left or was hidden drops out quietly). */
export function liveFollows(prefs: CrewPrefs, derived: Derived): string[] {
  return prefs.follows.filter((id) => {
    const d = derived.athletes.get(id);
    return !!d && d.athlete.active && !d.athlete.hiddenOnline;
  });
}

export interface CrewItem {
  /** Stable: the same news has the same id (for "new since you looked"). */
  id: string;
  athleteId: string;
  name: string;
  date: ISODate;
  /** The result it is about, when there is one (cheers attach to it). */
  perfId?: string;
  kind: 'pb' | 'stat' | 'badge' | 'streak' | 'feat';
  icon: string;
  text: string;
  /** Bonkers Feats: the joke under it and the cartoon a congrats plays. */
  quip?: string;
  anim?: FeatAnim;
}

const STAT_ICON: Partial<Record<RatingKey, string>> = { SPD: '⚡', END: '🫀', CLB: '⛰️', DSC: '🪂', NAV: '🧭', ARM: '🛡️', RACE: '🏁' };

/**
 * The news of these runners in the last `days` days, newest first: PBs, new best stat scores (the In-Form
 * lines on the boards), badges, and streak milestones. All of it is on the cards and boards already.
 */
export function crewFeed(derived: Derived, ids: string[], asOf: ISODate, config: Config, days = 14): CrewItem[] {
  const out: CrewItem[] = [];
  const recent = (date: ISODate) => date <= asOf && daysBetween(date, asOf) < days;
  for (const id of ids) {
    const d = derived.athletes.get(id);
    if (!d || d.athlete.hiddenOnline) continue;
    const name = displayName(d.athlete);
    const first = name.split(' ')[0];
    for (const pb of d.pbHistory) {
      if (!recent(pb.date) || pb.previousBest == null || pb.improvement == null) continue;
      const by = pb.measure === 'time' ? `${Math.round(pb.improvement)} s faster` : `+${Math.round(pb.improvement)}`;
      out.push({ id: `pb:${pb.perfId}:${pb.key}`, athleteId: id, name, date: pb.date, perfId: pb.perfId, kind: 'pb', icon: '⭐', text: `${first} set a PB: ${pb.label}, ${by}` });
    }
    for (const e of d.inForm) {
      if (e.type !== 'score' || !e.stat || !recent(e.date)) continue;
      out.push({ id: `stat:${e.perfId}:${e.stat}`, athleteId: id, name, date: e.date, perfId: e.perfId, kind: 'stat', icon: STAT_ICON[e.stat] ?? '📈', text: `${first}'s ${e.text.replace(/^(\w+) (\d+) → (\d+)$/, '$1 is up: $2 → $3')}` });
    }
    // Streak badges are left to the streak line below (it also catches a streak built again after a break).
    for (const b of d.badges) {
      if (!b.date || !recent(b.date) || b.kind === 'streak') continue;
      out.push({ id: `badge:${id}:${b.key}:${b.count ?? ''}`, athleteId: id, name, date: b.date, perfId: b.perfId, kind: 'badge', icon: b.icon, text: `${first} earned a badge: ${b.label}` });
    }
    // Bonkers Feats: "Bertie the Fire-Breathing Mountain Eater has climbed Tokyo Tower (333 m) since September."
    // Congrats attach to the feat's own id (a cheer's perfId).
    for (const f of d.feats ?? []) {
      if (!recent(f.date)) continue;
      out.push({ id: `feat:${f.id}`, athleteId: id, name, date: f.date, perfId: f.id, kind: 'feat', icon: f.icon, text: `${epicTitle(d.athlete)} ${f.text}`, quip: f.quip, anim: f.anim });
    }
    const s = d.streak;
    const last = s.weeks.filter((w) => w.state === 'counted').at(-1);
    const milestones = config.streak.milestones;
    if (last && (s.status === 'active' || s.status === 'frozen') && milestones.includes(s.currentStreak)) {
      const date = weekEnd(last.week, asOf);
      if (recent(date)) out.push({ id: `streak:${id}:${last.week}:${s.currentStreak}`, athleteId: id, name, date, kind: 'streak', icon: '🔥', text: `${first} has run ${s.currentStreak} weeks in a row` });
    }
  }
  const order: Record<CrewItem['kind'], number> = { feat: 0, pb: 1, stat: 2, badge: 3, streak: 4 };
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : order[a.kind] - order[b.kind] || a.name.localeCompare(b.name)));
}

/** The Sunday of a week, or today if that is earlier (a streak milestone is dated when its week was kept). */
function weekEnd(week: ISOWeek, asOf: ISODate): ISODate {
  const sunday = weekSunday(week);
  return sunday < asOf ? sunday : asOf;
}

export interface CrewRow {
  athleteId: string;
  name: string;
  me: boolean;
  /** This week: kept, still open, waiting for the coach, a holiday or frozen. */
  status: WeekStatus;
  streak: number;
  ovr?: number;
  /** Weeks in a row you have both kept (see togetherWeeks); undefined on your own row. */
  together?: number;
  /** A nudge would make sense: their week is still open (and it is not yours). */
  nudgeable: boolean;
}

/**
 * The crew board (Duolingo's friends list): you and the runners you follow, who has kept this week first, then
 * the longest streak. Nobody is named for missing a week anywhere else; here it is only the pupil's own choice
 * of crew, and an open week reads as "still to run", never as a failure.
 */
export function crewBoard(derived: Derived, me: string | undefined, ids: string[], today: ISODate, holidays: ReadonlySet<ISOWeek> = new Set()): CrewRow[] {
  const config = derived.config;
  const mine = me ? derived.athletes.get(me) : undefined;
  const rows: CrewRow[] = [];
  for (const id of [...(mine ? [mine.athlete.id] : []), ...ids.filter((x) => x !== me)]) {
    const d = derived.athletes.get(id);
    if (!d || d.athlete.hiddenOnline) continue;
    const tw = trailWeek(d, config, today, 0, holidays);
    const isMe = id === me;
    rows.push({
      athleteId: id,
      name: displayName(d.athlete),
      me: isMe,
      status: tw.status,
      streak: tw.streak,
      ovr: d.ratings.ovr.value,
      together: !isMe && mine ? togetherWeeks(mine, d, today) : undefined,
      nudgeable: !isMe && tw.status === 'open',
    });
  }
  const kept = (r: CrewRow) => (r.status === 'kept' ? 0 : r.status === 'pending' ? 1 : r.status === 'holiday' || r.status === 'frozen' ? 2 : 3);
  return rows.sort((a, b) => kept(a) - kept(b) || b.streak - a.streak || a.name.localeCompare(b.name));
}

/**
 * Weeks in a row both runners kept (Duolingo's friend streak), counting back from this week if both have kept
 * it, else from last week. A holiday or frozen week holds it for whoever had one; a week either missed ends it.
 */
export function togetherWeeks(a: AthleteDerived, b: AthleteDerived, today: ISODate): number {
  const sa = new Map(a.streak.weeks.map((w) => [w.week, w.state]));
  const sb = new Map(b.streak.weeks.map((w) => [w.week, w.state]));
  const held = (s: string | undefined) => s === 'counted' || s === 'holiday' || s === 'frozen';
  let week = isoWeek(today);
  if (!(sa.get(week) === 'counted' && sb.get(week) === 'counted')) week = addWeeks(week, -1);
  let n = 0;
  for (let i = 0; i < 260; i++) {
    const x = sa.get(week);
    const y = sb.get(week);
    if (!held(x) || !held(y)) break;
    if (x === 'counted' && y === 'counted') n++;
    week = addWeeks(week, -1);
  }
  return n;
}

/** Whether `from` may nudge `to` today (the screen offers it; the database allows one per pair per week). */
export function canNudge(derived: Derived, from: string | undefined, to: string, today: ISODate, holidays: ReadonlySet<ISOWeek> = new Set()): boolean {
  if (!from || from === to) return false;
  const d = derived.athletes.get(to);
  if (!d || d.athlete.hiddenOnline || !d.athlete.active) return false;
  return trailWeek(d, derived.config, today, 0, holidays).status === 'open';
}

/** Cheers on one result, counted by kind (most first), for the little row under it. */
export function cheerCounts(cheers: { kind: CheerKind; perfId: string; from: string }[], perfId: string, muted: readonly string[] = []): { kind: CheerKind; emoji: string; n: number }[] {
  const n = new Map<CheerKind, number>();
  for (const c of cheers) if (c.perfId === perfId && !muted.includes(c.from)) n.set(c.kind, (n.get(c.kind) ?? 0) + 1);
  return CHEERS.filter((c) => n.has(c.key))
    .map((c) => ({ kind: c.key, emoji: c.emoji, n: n.get(c.key)! }))
    .sort((a, b) => b.n - a.n);
}
