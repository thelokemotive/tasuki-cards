// Holiday Coach: a week-by-week plan for each holiday break and a "run near you" finder for wherever the
// runner is staying. Pure functions, no network. The runner's place is typed on their own phone and kept
// there (src/ui/pupil/train/HolidayCoach.tsx); it is never sent to Tasuki. The finder only builds links the
// runner chooses to open (Google Maps and parkrun's own site do the searching), so the coach never has to
// look up where anyone lives, and the lists are never out of date. See DECISIONS.md, "Holiday Coach".
import { addDays } from '../dates';
import type { WhiteSeason } from '../config';

export interface HolidayBlock {
  /** Monday of the first holiday week and Sunday of the last. */
  start: string;
  end: string;
  /** Mondays of the block's weeks, in order. */
  weeks: string[];
}

/** Consecutive holiday weeks of the season, grouped into breaks (Christmas, half-term, Easter). */
export function holidayBlocks(season: WhiteSeason): HolidayBlock[] {
  const mondays = [...new Set(season.holidayWeeks)].sort();
  const blocks: HolidayBlock[] = [];
  for (const m of mondays) {
    const last = blocks.at(-1);
    if (last && addDays(last.weeks.at(-1)!, 7) === m) {
      last.weeks.push(m);
      last.end = addDays(m, 6);
    } else blocks.push({ start: m, end: addDays(m, 6), weeks: [m] });
  }
  return blocks;
}

/** Days before a break when the plan is shown, so runners can set it up before they travel. */
export const HOLIDAY_LEAD_DAYS = 7;

/** The break the runner is in, or the one starting within the lead days, with the week number (0 before it starts). */
export function holidayNow(season: WhiteSeason, today: string, leadDays = HOLIDAY_LEAD_DAYS): { block: HolidayBlock; weekIndex: number } | undefined {
  for (const block of holidayBlocks(season)) {
    if (today > block.end) continue;
    if (today < addDays(block.start, -leadDays)) return undefined;
    const weekIndex = today < block.start ? 0 : block.weeks.filter((m) => m <= today).length;
    return { block, weekIndex };
  }
  return undefined;
}

export type HolidayTheme = 'settle' | 'explore' | 'hakone' | 'return' | 'only';

export interface HolidayWeekPlan {
  monday: string;
  theme: HolidayTheme;
  title: string;
  /** What counts this week, in one line. */
  target: string;
  /** Two or three short coaching points. */
  points: string[];
}

/** The Hakone Ekiden is run on 2 and 3 January and is on Japanese TV both mornings. */
function hasHakone(monday: string): boolean {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return days.some((d) => d.endsWith('-01-02') || d.endsWith('-01-03'));
}

/**
 * The plan for every week of a break. The research pack's minimum dose holds the whole way (two sessions on
 * different days, calf work in every one); runs outside are an extra, never the bar. Younger runners
 * (Y7–Y9) run outside only with an adult.
 */
export function holidayPlan(block: HolidayBlock, young: boolean): HolidayWeekPlan[] {
  const n = block.weeks.length;
  const withAdult = young ? ' with a parent or another adult' : '';
  return block.weeks.map((monday, i) => {
    const first = i === 0;
    const lastWeek = i === n - 1 && n > 1;
    if (hasHakone(monday))
      return {
        monday,
        theme: 'hakone',
        title: 'Hakone week',
        target: '2 sessions on different days. Watch the Ekiden on 2 and 3 January, then do one.',
        points: [
          'Hakone Ekiden is on TV on the mornings of 2 and 3 January (Nippon TV). Watch a leg, then do your Holiday Express straight after.',
          `Run outside? 20–30 minutes easy${withAdult}, then 4 strides of 15 seconds.`,
          'Festive week: any two days count, and rest days are training too.',
        ],
      };
    if (n === 1)
      return {
        monday,
        theme: 'only',
        title: 'Short break',
        target: '2 sessions on different days.',
        points: ['Two Holiday Express cards, or one card and one easy run.', `Find a run near you below and go${withAdult}.`],
      };
    if (first)
      return {
        monday,
        theme: 'settle',
        title: 'Land and settle',
        target: '2 Holiday Express cards on different days.',
        points: [
          'Travel day is a rest day. Start once you have slept.',
          'Use "Find a run near you" to pick your holiday route or parkrun.',
          'Calf raises in every session: your Achilles loses its spring fastest.',
        ],
      };
    if (lastWeek)
      return {
        monday,
        theme: 'return',
        title: 'Back to the snow',
        target: '2 sessions, the second at least two days before you travel.',
        points: ['Do your sessions early in the week, then rest for the journey.', 'Pack your trainers: the first gym session of term is the easiest to miss.'],
      };
    return {
      monday,
      theme: 'explore',
      title: 'Explore',
      target: '2 sessions, and a run outside if you can.',
      points: [
        `Try a parkrun or a park loop near you${withAdult}: 20–30 minutes easy, then 4 strides.`,
        'Upload the run from your watch or phone, and it moves the squad’s tasuki.',
        'Busy week? One Holiday Express card is 25 minutes, anywhere, no kit.',
      ],
    };
  });
}

export interface RunLink {
  id: 'parkrun' | 'park' | 'track' | 'club';
  label: string;
  hint: string;
  url: string;
}

/** Search links for running near a place, or near the phone's own location when no place is given. */
export function runNearLinks(place: string): RunLink[] {
  const p = place.trim().replace(/\s+/g, ' ');
  const near = p ? `near ${p}` : 'near me';
  const maps = (q: string) => `https://www.google.com/maps/search/${encodeURIComponent(`${q} ${near}`)}`;
  const web = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(`${q} ${near}`)}`;
  return [
    { id: 'parkrun', label: 'parkrun near you', hint: 'Free, timed 5 km every Saturday morning. Register once on parkrun’s site and take your barcode.', url: maps('parkrun') },
    { id: 'park', label: 'Parks and riverside paths', hint: 'A loop in a big park or along a river: no traffic, easy to repeat.', url: maps('park running path') },
    { id: 'track', label: 'Running tracks', hint: 'Many public tracks are open to everyone. Check the opening times first.', url: maps('athletics track') },
    { id: 'club', label: 'Junior running clubs and group runs', hint: 'Ask a parent to contact them first.', url: web('junior running club') },
  ];
}

/** The safety rules shown with the finder. Younger runners get the adult rule first. */
export function runSafety(young: boolean): string[] {
  return [
    young ? 'Run with a parent or another adult. Not on your own.' : 'Tell an adult where you are going and when you will be back. Take your phone.',
    'Daylight only. Wear something bright near roads.',
    'Cold: layers, hat and gloves. Hot: run early, carry water.',
    'Stop if anything hurts sharply, and log it with "something hurt" ticked.',
  ];
}
