// Bonkers Feats (Dec 2026): the Duolingo-style "look what your friend did" moments, made ridiculous on purpose.
// Each runner has an epic title ("Bertie the Fire-Breathing Mountain Eater", the same every time, worked out
// from their card) and every time their climb or distance since September passes a rung on a ladder of real
// heights and distances (the Fujiyama roller coaster, Tokyo Tower, Mount Fuji from the beach, Everest...), their
// crew sees it in Crew news and can send a 🎉 congrats, which pops up on the runner's phone as a daft cartoon.
//
// Positive only: a feat says what someone did, never what anyone did not do; there is no "missed" list and no
// ranking. A feat carries no session detail (no card, effort, minutes or "!"): only the rung, the date it was
// passed and the runner's own public name. The facts are real (heights to the metre as usually quoted); the
// jokes are not.
import type { Athlete, ISODate, Performance } from '../types';
import { displayName } from './display';

export type FeatAnim = 'coaster' | 'chomp' | 'rocket' | 'train' | 'yeti';

export interface Feat {
  /** Stable and unique per runner, rung and school year: congrats attach to it (as a cheer's perfId). */
  id: string;
  metric: 'climb' | 'km' | 'oneGo';
  /** The rung passed (metres or km). */
  at: number;
  date: ISODate;
  icon: string;
  /** Third person, without the name: "has climbed Tokyo Tower (333 m) since September." */
  text: string;
  /** The joke after it. */
  quip: string;
  /** The rung itself ("Tokyo Tower (333 m)"), for "congrats on climbing …". */
  what: string;
  anim: FeatAnim;
}

interface Rung {
  at: number;
  icon: string;
  what: string;
  quip: string;
  anim: FeatAnim;
}

/** Metres climbed since September. */
export const CLIMB_LADDER: Rung[] = [
  { at: 79, icon: '🎢', what: 'the lift hill of the Fujiyama roller coaster (79 m)', quip: 'No screaming was required. Some screaming happened anyway.', anim: 'coaster' },
  { at: 100, icon: '🦒', what: 'a tower of 18 giraffes standing on each other’s heads (100 m)', quip: 'The bottom giraffe would like a word.', anim: 'yeti' },
  { at: 333, icon: '🗼', what: 'Tokyo Tower (333 m)', quip: 'Then asked where the lift was.', anim: 'rocket' },
  { at: 634, icon: '🏙️', what: 'Tokyo Skytree (634 m)', quip: 'The pigeons up there have started paying rent.', anim: 'rocket' },
  { at: 828, icon: '🏗️', what: 'the Burj Khalifa (828 m), the tallest building on Earth', quip: 'Without touching the handrail once.', anim: 'rocket' },
  { at: 1000, icon: '🥤', what: '546 vending machines stacked on top of each other (1,000 m)', quip: 'Japan has about four million, so there are plenty left to climb.', anim: 'chomp' },
  { at: 2000, icon: '🗼', what: 'six Tokyo Towers stacked up (2,000 m)', quip: 'Tokyo has only one, so this was mostly imagination and legs.', anim: 'chomp' },
  { at: 3776, icon: '🗻', what: 'Mount Fuji, all the way from the beach (3,776 m)', quip: 'The mountain has been told to watch its back.', anim: 'chomp' },
  { at: 5895, icon: '🌍', what: 'Kilimanjaro, the roof of Africa (5,895 m)', quip: 'The giraffes have been informed.', anim: 'yeti' },
  { at: 8849, icon: '🏔️', what: 'EVEREST from sea level (8,849 m): the top of the world', quip: 'The yetis are holding an emergency meeting about this.', anim: 'yeti' },
  { at: 10000, icon: '✈️', what: '10,000 m: the height jumbo jets cruise at', quip: 'Pilots have been asked to look out for a runner.', anim: 'rocket' },
];

/** Km since September. */
export const KM_LADDER: Rung[] = [
  { at: 5, icon: '🚄', what: 'the length of 12 bullet trains parked nose to tail (5 km)', quip: 'The trains have asked for a rematch.', anim: 'train' },
  { at: 10, icon: '⚽', what: '95 football pitches end to end (10 km)', quip: 'The referee gave up after pitch 40.', anim: 'train' },
  { at: 21.1, icon: '🏅', what: 'a half marathon’s worth (21.1 km)', quip: 'Half a marathon. Whole legend.', anim: 'train' },
  { at: 42.2, icon: '🏛️', what: 'a whole marathon’s worth (42.2 km)', quip: 'The ancient Greeks would like a word.', anim: 'train' },
  { at: 100, icon: '🗻', what: '100 km: Tokyo to the foot of Mount Fuji as the crow flies', quip: 'No crow was involved.', anim: 'chomp' },
  { at: 217.1, icon: '🎌', what: 'the whole Hakone Ekiden (217.1 km), alone', quip: 'With nobody to hand the sash to. Respect.', anim: 'train' },
  { at: 515, icon: '🚅', what: '515 km: Tokyo to Osaka along the bullet-train line', quip: 'The Shinkansen is quietly embarrassed.', anim: 'train' },
];

/** One session, metres climbed. */
export const ONE_GO_LADDER: Rung[] = [
  { at: 300, icon: '🔥', what: '300 m up in ONE session', quip: 'Stairs everywhere are nervous.', anim: 'coaster' },
  { at: 800, icon: '🌋', what: '800 m up in ONE session: the whole Hakone mountain leg', quip: 'Gods of the mountain, look out.', anim: 'chomp' },
];

const ADJ = ['Fire-Breathing', 'Thunder-Footed', 'Turbo-Charged', 'Cloud-Bothering', 'Moon-Booted', 'Snow-Munching', 'Lava-Legged', 'Glacier-Gobbling', 'Volcano-Powered', 'Rocket-Kneed', 'Hurricane-Haired', 'Rainbow-Sneakered', 'Lightning-Laced', 'Yeti-Wrestling', 'Noodle-Fuelled', 'Avalanche-Proof'];
const NOUN = ['Mountain Eater', 'Hill Muncher', 'Summit Goblin', 'Trail Yeti', 'Ridge Dragon', 'Peak Pirate', 'Slope Ninja', 'Cliff Kraken', 'Switchback Wizard', 'Altitude Alpaca', 'Gradient Gremlin', 'Contour Crusher', 'Boulder Bandit', 'Snowline Samurai', 'Treadmill Tamer', 'Hill Gobbler'];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** "Bertie the Fire-Breathing Mountain Eater": the runner's public first name, the same title every time. */
export function epicTitle(a: Athlete): string {
  return `${displayName(a).split(' ')[0]} the ${ADJ[hash(a.id) % ADJ.length]} ${NOUN[hash(`${a.id}/noun`) % NOUN.length]}`;
}

/** 1 September of the school year `d` is in (feats count from then). */
export function schoolYearStart(d: ISODate): ISODate {
  const y = Number(d.slice(0, 4));
  return Number(d.slice(5, 7)) >= 9 ? `${y}-09-01` : `${y - 1}-09-01`;
}

/** Distance and climb of one result that counts (verified, not deleted); gym runs give their own km and climb. */
function moved(p: Performance): { km: number; climb: number } {
  if (p.deleted || p.verified === false) return { km: 0, climb: 0 };
  if (p.kind === 'gym_session') return { km: p.gym?.km ?? 0, climb: p.gym?.climbM ?? 0 };
  return { km: p.distanceKm ?? 0, climb: p.climbM ?? 0 };
}

/** Every rung this runner has passed since `since`, oldest first (the date is the result that passed it). */
export function featsFor(athleteId: string, perfs: Performance[], since: ISODate, asOf: ISODate): Feat[] {
  const year = since.slice(0, 4);
  const out: Feat[] = [];
  let km = 0;
  let climb = 0;
  const id = (code: string) => `${athleteId}~${code}~${year}`.slice(0, 64);
  const sorted = perfs.filter((p) => p.date >= since && p.date <= asOf).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const p of sorted) {
    const m = moved(p);
    if (!m.km && !m.climb) continue;
    const before = { km, climb };
    km += Math.max(0, m.km);
    climb += Math.max(0, m.climb);
    // One result can pass several rungs: only the top one is news.
    const c = CLIMB_LADDER.filter((r) => before.climb < r.at && climb >= r.at).at(-1);
    if (c) out.push({ id: id(`c${c.at}`), metric: 'climb', at: c.at, date: p.date, icon: c.icon, text: `has climbed ${c.what} since September.`, quip: c.quip, what: c.what, anim: c.anim });
    const k = KM_LADDER.filter((r) => before.km < r.at && km >= r.at).at(-1);
    if (k) out.push({ id: id(`k${k.at}`), metric: 'km', at: k.at, date: p.date, icon: k.icon, text: `has run ${k.what} since September.`, quip: k.quip, what: k.what, anim: k.anim });
    const oneGo = [...ONE_GO_LADDER].reverse().find((r) => m.climb >= r.at);
    if (oneGo && !out.some((f) => f.metric === 'oneGo' && f.at >= oneGo.at))
      out.push({ id: id(`g${oneGo.at}`), metric: 'oneGo', at: oneGo.at, date: p.date, icon: oneGo.icon, text: `went ${oneGo.what}.`, quip: oneGo.quip, what: oneGo.what, anim: oneGo.anim });
  }
  return out;
}

/** The next rung up for the runner's own screen ("120 m to Tokyo Tower"). */
export function nextRung(totals: { km: number; climb: number }): { metric: 'climb' | 'km'; left: number; what: string } | undefined {
  const c = CLIMB_LADDER.find((r) => r.at > totals.climb);
  const k = KM_LADDER.find((r) => r.at > totals.km);
  const cf = c ? totals.climb / c.at : 0;
  const kf = k ? totals.km / k.at : 0;
  if (c && (!k || cf >= kf)) return { metric: 'climb', left: Math.ceil(c.at - totals.climb), what: c.what };
  if (k) return { metric: 'km', left: Math.round((k.at - totals.km) * 10) / 10, what: k.what };
  return undefined;
}

/** Totals since `since` (for the runner's own screen only; never published as numbers). */
export function totalsSince(perfs: Performance[], since: ISODate, asOf: ISODate): { km: number; climb: number } {
  let km = 0;
  let climb = 0;
  for (const p of perfs) {
    if (p.date < since || p.date > asOf) continue;
    const m = moved(p);
    km += Math.max(0, m.km);
    climb += Math.max(0, m.climb);
  }
  return { km: Math.round(km * 10) / 10, climb: Math.round(climb) };
}

/** "for climbing Tokyo Tower (333 m)": the line under a congrats. */
export function featFor(f: Feat): string {
  return f.metric === 'climb' ? `for climbing ${f.what}` : f.metric === 'km' ? `for running ${f.what}` : `for going ${f.what}`;
}
