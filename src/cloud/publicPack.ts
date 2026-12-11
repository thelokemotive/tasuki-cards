// The view-only copy of the squad that every @harrowappi.jp account can read (pupils and staff who are
// not coaches). Coaches' devices build it from the full data and publish it; it holds only what is already
// public on cards, boards and the projector:
// - nothing identifying for runners whose family opted out ("Hidden runner", no card)
// - names as each runner's display setting shows them (full, first name + initial, or alias); no aliases
// - no dates of birth, no coach notes, no raw pasted text, no correction history
// - no winter soreness, pain flags or session notes (health information stays with the coach)
// - Winter Coach: each runner's Winter Form numbers and their last 14 days of sessions as date + card only
// - nothing else from White Season beyond the main streak count: no gym sessions (counts, cards, "!" flags), no
//   freezes of any kind, no frost, no Winter Shield, no winter badges (coach-only, spec §11)
// - ratings computed by the coach from the full data (so they match the printed cards), with every age
//   rounded down to whole years.
import { gpxForPublic } from '../engine/gpx';
import type { Athlete, DataSnapshot, Participation, Performance } from '../types';
import type { WinterSummary } from '../engine/winter';
import type { AthleteDerived, Derived } from '../engine/derive';
import { displayName } from '../engine/display';
import { inWhiteSeason } from '../engine/white';
import { daysBetween } from '../engine/dates';

export interface PublicData {
  snapshot: DataSnapshot;
  derived: Derived;
}

export const HIDDEN_NAME = 'Hidden runner';

function publicAthlete(a: Athlete): Athlete {
  const name = a.hiddenOnline ? HIDDEN_NAME : displayName(a);
  return { ...a, givenName: name, familyName: '', preferredName: name, displayMode: 'full', publicAlias: undefined, aliases: [], dob: undefined, notes: undefined, schoolAccounts: undefined, email: undefined, heightCm: undefined, heightMeasuredOn: undefined, summitPass: undefined, winterProgramme: undefined, trust: undefined };
}

function publicPerf(p: Performance): Performance {
  return { ...p, rawInput: '', history: [], ...(p.gpx ? { gpx: gpxForPublic(p.gpx) } : {}) };
}

/**
 * JSON text of the public copy. Maps are kept. A runner whose family opted out is left out altogether: no
 * card, no results, no place on any board. Nothing in it gives away a birthday: every `age` is rounded down to
 * whole years, and the figures worked out from the exact age (the standard time and the age grade behind a
 * score, and the working of the 5 km prediction) are rounded so the age cannot be worked back from them.
 */
/** Winter top-ups without soreness, where it hurts, or notes: how a pupil feels is health information, for the coach only. */
function publicParticipation(p: Participation): Participation {
  if (!p.topUp) return p;
  const { soreness: _s, soreWhere: _w, note: _n, ...topUp } = p.topUp;
  return { ...p, topUp };
}

/** Winter summary without the soreness and pain nudges (and a next step that might mention them). */
function publicWinter(w: WinterSummary | undefined): WinterSummary | undefined {
  if (!w) return w;
  const health = w.flags.some((f) => f.kind === 'soreness' || f.kind === 'pain' || f.kind === 'volume' || f.kind === 'growth');
  return { ...w, flags: w.flags.filter((f) => f.kind === 'return' || f.kind === 'spike'), next: health ? '' : w.next };
}

/**
 * The streak without White Season detail: a White week that was frosted or frozen reads as a held (holiday)
 * week, so the copy shows neither frost nor freezes.
 */
function publicStreak(d: AthleteDerived): AthleteDerived['streak'] {
  if (!d.white) return d.streak;
  const white = new Set(d.white.weeks.map((w) => w.week));
  const weeks = d.streak.weeks.map((w) => (white.has(w.week) && w.state === 'frozen' ? { ...w, state: 'holiday' as const } : w));
  const status = d.streak.status === 'frozen' && white.has(d.streak.weeks.at(-1)?.week ?? '') ? 'active' : d.streak.status;
  return { ...d.streak, weeks, status };
}

export function makePublicPack(snapshot: DataSnapshot, derived: Derived): string {
  const keep = new Set(snapshot.athletes.filter((a) => !a.hiddenOnline).map((a) => a.id));
  const athletes = new Map<string, AthleteDerived>();
  for (const [id, d] of derived.athletes) {
    if (!keep.has(id)) continue;
    athletes.set(id, {
      ...d,
      athlete: publicAthlete(d.athlete),
      perfs: d.perfs.filter((p) => !p.deleted && p.kind !== 'gym_session').map(publicPerf),
      ratings: { ...d.ratings, perfScores: d.ratings.perfScores.filter((s) => s.kind !== 'gym_session') },
      streak: publicStreak(d),
      winter: publicWinter(d.winter),
      white: undefined,
      winterBadges: [],
      // Winter Coach: the Form numbers, and the last 14 days of sessions as date and card only (so the runner's
      // own app can suggest the next card). Never effort, "!" flags, freezes or frost.
      form: d.form && {
        ...d.form,
        tendonAlert: false,
        done: d.form.done.filter((x) => daysBetween(x.date, d.form!.asOf) < 14).map((x) => ({ date: x.date, card: x.card, ...(x.workout ? { workout: x.workout } : {}) })),
      },
    });
  }
  const pub: PublicData = {
    snapshot: {
      ...snapshot,
      athletes: snapshot.athletes.filter((a) => keep.has(a.id)).map(publicAthlete),
      performances: snapshot.performances.filter((p) => keep.has(p.athleteId) && !p.deleted && p.kind !== 'gym_session').map(publicPerf),
      participation: snapshot.participation.filter((p) => keep.has(p.athleteId) && !(p.type === 'freeze' && (p.freezeKind || inWhiteSeason(p.date, derived.config.winter.season)))).map(publicParticipation),
      achievements: snapshot.achievements.filter((x) => keep.has(x.athleteId)),
      meta: { coachName: snapshot.meta.coachName },
      // The athletes' Summit passes and winter roster flags stay with the coach too (publicAthlete).
    },
    derived: {
      ...derived,
      athletes,
      surges: derived.surges.filter((x) => keep.has(x.athleteId)),
      courseRecords: derived.courseRecords.filter((x) => keep.has(x.athleteId)),
      ekiden: undefined,
    },
  };
  const to = (x: number, step: number) => Math.round(x / step) * step;
  return JSON.stringify(pub, (key, value) => {
    if (value instanceof Map) return { __map: [...value.entries()] };
    if (typeof value !== 'number') return value;
    if (key === 'age') return Math.floor(value);
    if (key === 'standardSec') return to(value, 5);
    if (key === 'ageGrade') return Number(value.toFixed(2));
    // END/CLB working (PerfScore.byStat): the credited age grade and the durability credit both follow the exact age.
    if (key === 'creditedAgeGrade' || key === 'durability' || key === 'durabilityTypical') return Number(value.toFixed(2));
    if (key === 'exponent') return Number(value.toFixed(2));
    if (key === 'growthPct') return Number(value.toFixed(0));
    if (key === 'fiveKThen' || key === 'fiveKNow') return to(value, 5);
    return value;
  });
}

export function readPublicPack(json: string): PublicData {
  return JSON.parse(json, (_key, value) => (value && typeof value === 'object' && Array.isArray(value.__map) ? new Map(value.__map) : value)) as PublicData;
}
