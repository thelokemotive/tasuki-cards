// The winter story and Trail Craft. The squad's Winter Ekiden runs the real Hakone route (217.1 km, ten legs);
// each leg is a chapter that opens when the squad's tasuki reaches it, and Play Mode's rest screens tell one
// short beat at a time: the leg, the race, or the science of what the pupil is doing right now. Nothing is
// random (no loot boxes, no variable rewards): the chapter follows the squad's real kilometres and the beat
// follows the step. Trail Craft is a set of skills unlocked by doing things, all deterministic, all private.
import type { SpiritId } from '../spirits';
import { addDays, isoWeek } from '../dates';
import type { DoneSession } from './plan';
import type { RouteStation } from '../config';

export interface Chapter {
  leg: number;
  from: string;
  to: string;
  km: number;
  title: string;
  spirit: SpiritId;
  text: string;
}

const LEG_STORY: { title: string; spirit: SpiritId; text: string }[] = [
  { title: 'The start in the dark', spirit: 'eagle', text: 'The Hakone Ekiden starts at 8 a.m. on 2 January outside a newspaper office in Ōtemachi, Tokyo. Twenty university teams have raced it almost every year since 1920. Leg 1 is a long, tactical pack run to Tsurumi.' },
  { title: 'The aces’ leg', spirit: 'falcon', text: 'Leg 2 is where teams put their fastest runner (the “ace”). Near the end comes Gondazaka, a long hill that has broken many a fast start: patience first, then push.' },
  { title: 'Along the sea', spirit: 'eagle', text: 'Leg 3 turns to the coast at Shōnan. On a clear morning runners see Mount Fuji across the bay, and the sea wind decides whether it is a fast day or a hard one.' },
  { title: 'Rolling to Odawara', spirit: 'monkey', text: 'Leg 4 rolls along the old Tōkaidō road to Odawara, the castle town at the foot of the mountains. Everyone knows what comes next.' },
  { title: 'Yama-nobori: the mountain', spirit: 'serow', text: 'Leg 5, the most famous leg in Japanese running: from Odawara up the Hakone pass to Lake Ashi, climbing about 800 metres. Runners who own it are called “gods of the mountain”. Short steps, steady arms, like a serow.' },
  { title: 'Yama-kudari: the descent', spirit: 'pika', text: 'Day 2 starts at Lake Ashi and leg 6 plunges back down the mountain. Downhill is fast and hard on the quads and knees: the runners who train for braking win it.' },
  { title: 'Back to the coast', spirit: 'owl', text: 'Leg 7 runs from Odawara to Hiratsuka. The morning sun is behind the runners now, and team managers in following cars read the splits and shout one instruction.' },
  { title: 'Yugyōji hill', spirit: 'serow', text: 'Leg 8 has the famous long climb at Yugyōji temple in Fujisawa, late in the leg when legs are tired. It rewards runners who kept their strength work going.' },
  { title: 'The kuri-age line', spirit: 'rabbit', text: 'If a team’s tasuki does not arrive in time, its next runner must start with a white spare sash (kuri-age). Teams fight to the line to keep their own colours moving: that is what “keep the tasuki moving” means.' },
  { title: 'Home to Ōtemachi', spirit: 'monkey', text: 'Leg 10 brings the tasuki back to Ōtemachi. Huge crowds line the last kilometre. Every team that finishes, first or last, finishes together.' },
];

/** The ten chapters from the configured route (Hakone by default). */
export function chapters(route: RouteStation[]): Chapter[] {
  const st = [...route].sort((a, b) => a.km - b.km);
  const out: Chapter[] = [];
  for (let i = 1; i < st.length; i++) {
    const s = LEG_STORY[(i - 1) % LEG_STORY.length];
    out.push({ leg: i, from: st[i - 1].name, to: st[i].name, km: Math.round((st[i].km - st[i - 1].km) * 10) / 10, ...s });
  }
  return out;
}

/** The chapter the squad is on (leg 1 before any km; the last once finished). */
export function chapterAt(totalKm: number, route: RouteStation[]): { chapter: Chapter; kmIntoLeg: number; legKm: number; opened: Chapter[] } {
  const list = chapters(route);
  const st = [...route].sort((a, b) => a.km - b.km);
  let i = 0;
  while (i < list.length - 1 && totalKm >= st[i + 1].km) i++;
  const into = Math.max(0, totalKm - st[i].km);
  return { chapter: list[i], kmIntoLeg: Math.round(Math.min(into, list[i].km) * 10) / 10, legKm: list[i].km, opened: list.slice(0, i + 1) };
}

/** Why-this-matters beats for rest screens, by exercise (8-second reads; sourced in the research pack). */
const SCIENCE: Record<string, string> = {
  'calf-straight': 'Rigid ski boots switch your calves off. Slow 3-second lowers are how your Achilles stays springy for April.',
  'calf-bent': 'Bent-knee raises work the soleus, the calf muscle that takes the biggest load in every running stride.',
  pogo: 'Pogos train your Achilles to bounce like a spring. Springs fade fastest in winter: a few quick sets keep them.',
  'snap-down': 'Landing well is a skill. Quiet, soft landings now mean fewer sore knees when the trails open.',
  skater: 'Side-to-side bounds train the hips that keep your knees safe on rough ground and downhill turns.',
  squat: 'Strong legs make every running step cheaper: young runners who lift twice a week improve their running economy.',
  'split-squat': 'One leg at a time is how you run. Split squats find (and fix) the weaker side.',
  'step-up': 'A step-up is a hill in slow motion. Drive through the whole foot, stand tall at the top.',
  'step-down': 'Lowering slowly trains braking: the quads and knees that do the work on every descent.',
  rdl: 'Hamstrings and glutes are your uphill engine. The hinge teaches them to work together.',
  'leg-curl': 'Strong hamstrings protect against the most common sprinting strain.',
  nordic: 'Nordics are one of the best-researched ways to protect hamstrings. Lower as slowly as you can.',
  'dead-bug': 'A steady trunk stops energy leaking at every stride: slow and controlled beats fast.',
  'side-plank': 'Side planks hold your pelvis level on one leg: that is what running is, one leg at a time.',
  'wall-sit': 'Holding still under load strengthens the quads and calms a grumpy knee, with no impact at all.',
  bridge: 'Glutes switched on = less work for your lower back and knees.',
  tibialis: 'The muscle at the front of your shin catches every footstrike. Ski boots rest it all winter; this wakes it up.',
  treadmill: 'Incline running builds the engine with less pounding than flat speed work: hills are speed work in disguise.',
  row: 'Arms drive legs. A strong back keeps you tall when you are tired at the end of a race.',
  'push-up': 'Upper-body strength keeps your posture tall on long climbs and helps your arm drive.',
  'leg-extension': 'Strong quads protect the knee on steep descents.',
};

const GENERIC = [
  'Rest is part of the set: your muscles refill their fast energy in about a minute.',
  'Breathe out slowly through your mouth: a long breath out calms your heart rate faster.',
  'Two short sessions a week keep almost all of your autumn fitness (research: 94–100%).',
  'Every card you log moves the squad’s tasuki along the Hakone route.',
];

/** The beat shown on a rest screen: the next exercise's why, the chapter, or a general one. Deterministic. */
export function restBeat(i: number, nextEx: string | undefined, chapter?: Chapter): { title: string; text: string } {
  if (nextEx && SCIENCE[nextEx] && i % 3 !== 2) return { title: 'Why this matters', text: SCIENCE[nextEx] };
  if (chapter && i % 3 === 2) return { title: `Leg ${chapter.leg}: ${chapter.title}`, text: chapter.text };
  return { title: 'Trail tip', text: GENERIC[i % GENERIC.length] };
}

// ------------------------------------------------------------------------------------------------ Trail Craft

/** Things the phone saw happen (kept on the pupil's own phone). */
export interface CraftEvents {
  playFinished?: number;
  playPartner?: number;
  /** Check-ins where the pupil said they were sore or short of sleep (honesty is a skill). */
  honestCheckins?: number;
  fileUploads?: number;
  balanceChecks?: number;
  springChecks?: number;
}

export interface Craft {
  id: string;
  name: string;
  spirit: SpiritId;
  how: string;
  earned: boolean;
  /** "2 of 3" when partly there. */
  progress?: string;
}

function weeksWithTwo(done: DoneSession[]): string[] {
  const days = new Map<string, Set<string>>();
  for (const d of done) {
    const w = isoWeek(d.date);
    if (!days.has(w)) days.set(w, new Set());
    days.get(w)!.add(d.date);
  }
  return [...days.entries()].filter(([, s]) => s.size >= 2).map(([w]) => w).sort();
}

function longestRun(weeks: string[]): number {
  let best = 0;
  let run = 0;
  let prev: string | undefined;
  for (const w of weeks) {
    run = prev && isoWeek(addDays(mondayOf(prev), 7)) === w ? run + 1 : 1;
    best = Math.max(best, run);
    prev = w;
  }
  return best;
}

function mondayOf(week: string): string {
  const [y, n] = week.split('-W').map(Number);
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const day = jan4.getUTCDay() || 7;
  const mon = new Date(jan4.getTime() + ((n - 1) * 7 - (day - 1)) * 86400000);
  return mon.toISOString().slice(0, 10);
}

/** Trail Craft, in the order a pupil usually meets them. `done` is this winter's sessions. */
export function trailCraft(done: DoneSession[], ev: CraftEvents): Craft[] {
  const sorted = [...done].sort((a, b) => (a.date < b.date ? -1 : 1));
  const cards = new Set(sorted.map((d) => d.card));
  let comeback = false;
  for (let i = 1; i < sorted.length; i++) if (Math.round((Date.parse(sorted[i].date) - Date.parse(sorted[i - 1].date)) / 86400000) >= 6) comeback = true;
  const climb = Math.max(0, ...sorted.map((d) => d.climbM ?? 0));
  const springs = sorted.filter((d) => d.card === 'E' || d.card === 'A' || d.card === 'S' || d.card === 'X' || d.card === 'H').length;
  const twoWeeks = weeksWithTwo(sorted);
  const streak = longestRun(twoWeeks);
  const deck = ['E', 'A', 'S', 'X'].filter((c) => cards.has(c as DoneSession['card'])).length;
  const c = (id: string, name: string, spirit: SpiritId, how: string, earned: boolean, progress?: string): Craft => ({ id, name, spirit, how, earned, ...(progress && !earned ? { progress } : {}) });
  return [
    c('first', 'First Tasuki', 'monkey', 'Log your first winter session.', sorted.length >= 1),
    c('two-day', 'Two-Day Week', 'eagle', 'Two sessions on different days in one week.', twoWeeks.length >= 1),
    c('full-card', 'Full Card', 'panda', 'Finish a whole session in Play Mode.', (ev.playFinished ?? 0) >= 1),
    c('dugong', 'Dugong Wisdom', 'dugong', 'Tell the check-in honestly when you are sore or short of sleep. Training smart is a skill.', (ev.honestCheckins ?? 0) >= 1),
    c('amami', 'Amami Comeback', 'rabbit', 'Come back after a week or more away. Everyone misses some; coming back is the skill.', comeback),
    c('springs', 'Hot-Floor Springs', 'pika', 'Six gym or home cards (every card starts with springs).', springs >= 6, `${Math.min(springs, 6)} of 6`),
    c('serow', 'Serow Steps', 'serow', 'Climb 100 m in one logged run (a watch file or the treadmill’s calories).', climb >= 100, climb ? `${climb} m so far` : undefined),
    c('watch', 'Watchkeeper', 'owl', 'Upload a run from a watch or phone file.', (ev.fileUploads ?? 0) >= 1),
    c('partner', 'You-Go-I-Go', 'monkey', 'Finish a session in Partner Mode.', (ev.playPartner ?? 0) >= 1),
    c('panda', 'Red Panda Balance', 'panda', 'Do the eyes-closed balance check twice, a week or more apart.', (ev.balanceChecks ?? 0) >= 2, `${ev.balanceChecks ?? 0} of 2`),
    c('deck', 'Full Deck', 'falcon', 'Try an Engine, an Armour, a Ski Fix and an Express card.', deck >= 4, `${deck} of 4`),
    c('shield3', 'Three-Week Shield', 'eagle', 'Two sessions a week, three weeks in a row.', streak >= 3, `${streak} of 3`),
  ];
}

/** The coach's 4-part script for the weekly voice note, with this week's squad numbers filled in. */
export function dispatchScript(teamKm: number | undefined, route: RouteStation[]): string[] {
  const at = chapterAt(teamKm ?? 0, route);
  return [
    `0:00–0:15 Squad story: “Squad, we’ve carried the tasuki ${(teamKm ?? 0).toFixed(1)} km: we’re on leg ${at.chapter.leg}, ${at.chapter.from} to ${at.chapter.to}.” Praise the squad, never one runner.`,
    '0:15–0:30 Snow to trail: one thing skiing misses (calves in stiff boots, springs, hills) and the card that fixes it this week.',
    '0:30–0:45 One skill to try: the Red Panda balance check, a slow 3-second calf lower, or quiet landings.',
    '0:45–1:00 Warmth and permission: exams and tiredness happen. A 20-minute Express card counts, and rest days are training.',
  ];
}
