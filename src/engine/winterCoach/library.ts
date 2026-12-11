// The Winter Coach exercise and workout library (White Season 2026–27).
// Sources: the coach's research pack, December 2026 — "Youth Strength Training for Distance and Trail Runners
// with Simple Gym Kit" (sessions 1–8, master exercise table, levels L1–L4 from the 3-plate screen, OMNI-RES/RIR
// effort, stop rules), "Incline Treadmill Training … for Adolescent Runners" (six incline sessions, safety
// rules) and "Curated Exercise Demonstration Library" (vetted video links). See DECISIONS.md, "Winter Coach".
//
// Workouts use the White Season card letters, so the app, the laminated pack and the Gym Log sheet speak one
// language: E Engine (incline treadmill), A Armour (strength and tendons), S Ski Fix (ski or snowboard
// maintenance), X Express (20 minutes), H Holiday Express (bodyweight, at home). Tier 1 Base · 2 Mid · 3 Summit
// maps to training level L1 · L2–L3 · L4.
import type { Quality } from './form';

export type Level = 1 | 2 | 3 | 4;

export interface Video {
  url: string;
  publisher: string;
  /** No adverts on the page itself (YouTube links may show adverts). */
  adFree: boolean;
}

export interface Exercise {
  id: string;
  name: string;
  /** Gym version (kit). */
  kit: string;
  /** What to do with no equipment. */
  bodyweight: string;
  targets: Quality[];
  /** Sets × reps · effort at L1, L2, L3, L4. */
  rx: [string, string, string, string];
  cues: string[];
  faults?: string[];
  video?: Video;
  /** Extra written guide (NHS sheet, coaching cues). */
  guide?: Video;
  /** Shown in amber: when to stop or swap. */
  caution?: string;
}

const yt = (id: string, publisher: string): Video => ({ url: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`, publisher, adFree: false });
const FITTOPLAY = (sport: string, label: string): Video => ({ url: `https://fittoplay.org/sports/${sport}/${sport}/`, publisher: `Fittoplay (Oslo Sports Trauma Research Center, IOC) · ${label}`, adFree: true });
const NHS_ANKLE_STRENGTH: Video = { url: 'https://northcheshireandmersey.nhs.uk/media/r0qhyaba/ankle-strengthening-exercises-patient-advice-sheet.pdf', publisher: 'North Cheshire & Mersey NHS (illustrated sheet)', adFree: true };
const NHS_ANKLE_ROM: Video = { url: 'https://northcheshireandmersey.nhs.uk/media/5ndj32ll/ankle-range-of-motion-exercises-patient-advice-sheet.pdf', publisher: 'North Cheshire & Mersey NHS (illustrated sheet)', adFree: true };
const NHS_KNEE: Video = { url: 'https://www.cuh.nhs.uk/patient-information/knee-exercises/', publisher: 'Cambridge University Hospitals NHS', adFree: true };

/** Effort, by level: the pictorial OMNI-RES scale for L1 (ages 11–14), reps in reserve above. Never to failure. */
export const EFFORT: Record<Level, string> = {
  1: 'OMNI 5–6: you could do 4 or more extra reps',
  2: 'Stop with 3–4 reps left in the tank',
  3: 'Stop with 2–3 reps left in the tank',
  4: 'Stop with about 2 left: never to failure',
};

export const EXERCISES: Exercise[] = [
  {
    id: 'squat',
    name: 'Goblet squat',
    kit: 'Kettlebell or dumbbell held at the chest (barbell squat only at L3–L4, after PHV, with collars)',
    bodyweight: 'Bodyweight tempo squat (3 s down), then squat to a low box',
    targets: ['strength', 're'],
    rx: ['2 × 10–12', '3 × 8–10', '3 × 6–8', '3–4 × 4–6'],
    cues: ['Tripod foot planted.', 'Sit between your heels; knees over your 2nd toes.', 'Tall chest, drive up fast.'],
    faults: ['Knees cave in: "push the floor apart".', 'Heels lift: do ankle rocks first.', 'Lower back rounds: stop higher.'],
    video: yt('P5a5dgbHm_s', 'University of Wyoming Campus Recreation'),
  },
  {
    id: 'split-squat',
    name: 'Rear-foot-elevated split squat',
    kit: 'Two dumbbells and a bench (static split squat at L1)',
    bodyweight: 'Static split squat, then rear foot on a bench or step (3-1-1 tempo)',
    targets: ['strength', 'patellar', 're'],
    rx: ['2 × 10 each leg (static)', '2–3 × 8–10 each leg', '3 × 8 each leg', '3 × 6–8 each leg'],
    cues: ['Start on your weaker leg (snowboarders: front leg).', '80% of your weight on the front foot.', 'Back knee drops straight down.'],
    faults: ['Pushing off the back foot: shorten the stance.', 'Front knee drifts in: "knee over the outer laces".'],
    video: yt('MCdAyW-JENE', 'Human Kinetics'),
    guide: yt('tQBRNpjk2Bw', 'Human Kinetics (split squat first)'),
  },
  {
    id: 'step-up',
    name: 'High step-up',
    kit: 'Dumbbells or a kettlebell, sturdy 30–45 cm box',
    bodyweight: 'Step-up onto a bench or two stairs, 3 s lowering',
    targets: ['strength', 'power'],
    rx: ['2 × 10 each leg (low box)', '3 × 8–10 each leg', '3 × 8 each leg', '3 × 6–8 each leg'],
    cues: ['Drive through the whole front foot.', 'No push from the back toes.', 'Stand tall, squeeze the glute at the top.'],
    video: yt('I9lUOenjk9U', 'Catalyst Athletics'),
    guide: NHS_KNEE,
  },
  {
    id: 'step-down',
    name: 'Slow step-down (downhill braking)',
    kit: '15–25 cm step; light dumbbells at L3–L4',
    bodyweight: 'Step down from a low stair or kerb, 3–4 s lowering',
    targets: ['strength', 'patellar'],
    rx: ['2 × 8 each leg (10 cm)', '2 × 8–10 each leg (15 cm)', '3 × 8 each leg (20 cm)', '3 × 6–8 each leg (25 cm)'],
    cues: ['Lower for 3–4 seconds, count aloud.', 'Tap the heel lightly, do not crash.', 'Knee over the middle toe.'],
    caution: 'Pain under the kneecap above 2/10: stop and use a lower step (growth-plate rule).',
    guide: NHS_KNEE,
  },
  {
    id: 'leg-extension',
    name: 'Leg extension (slow) or wall sit',
    kit: 'Leg extension machine, pad just above the ankle',
    bodyweight: 'Wall sit (60–90° knee bend), then single-leg holds',
    targets: ['strength', 'patellar'],
    rx: ['2 × 30 s wall sit or 2 × 12 light', '2–3 × 10 (3 s lowering)', '3 × 8 each leg', '3 × 6–8 single leg'],
    cues: ['Knee in line with the machine pivot.', 'Lift smoothly, pause 1 s, lower for 3 s.'],
    caution: 'Knee pain (Osgood-Schlatter): swap to 5 × 30–45 s pain-free holds at 60°.',
    video: yt('WrWHG7FBTEw', 'University of Wyoming Campus Recreation'),
  },
  {
    id: 'rdl',
    name: 'Romanian deadlift (two legs or single leg)',
    kit: 'Kettlebell deadlift (L1), dumbbell RDL (L2), barbell or single-leg dumbbell (L3–L4)',
    bodyweight: 'Hip hinge with a stick, then kickstand RDL, then single-leg RDL',
    targets: ['strength'],
    rx: ['2 × 10–12 KB deadlift', '3 × 8–10 DB RDL', '3 × 8 (BB or single-leg DB)', '3–4 × 6'],
    cues: ['Soft knees.', 'Push your hips back to the wall behind you.', 'Weights shave your thighs; squeeze glutes to stand.'],
    faults: ['Back rounds: stop at mid-shin.', 'Hips open on single-leg: point the back toes at the floor.'],
    video: yt('kcjvd7M3-eg', 'Human Kinetics (kettlebell deadlift)'),
    guide: yt('i75JkVNBTJw', 'The Rotherham NHS Foundation Trust (single-leg, bodyweight)'),
  },
  {
    id: 'leg-curl',
    name: 'Seated leg curl',
    kit: 'Seated leg curl machine, lap pad snug',
    bodyweight: 'Towel or sock slider curl on your back (2 legs up, 1 down)',
    targets: ['strength'],
    rx: ['2 × 10–12', '3 × 10 (3 s return)', '3 × 8–10', '3 × 6–8'],
    cues: ['Thigh pad locked firmly.', 'Curl heels back smoothly, 3 s back to nearly straight.'],
    video: yt('-VwUggI44iM', 'University of Wyoming Campus Recreation'),
  },
  {
    id: 'nordic',
    name: 'Nordic hamstring progression',
    kit: 'Mat and a partner holding your ankles (or ankles under a fixed bar)',
    bodyweight: 'Glute bridge with heels raised, then single-leg bridge (L1–L2)',
    targets: ['strength'],
    rx: ['2 × 10 bridge', '2–3 × 8 single-leg bridge each leg', '2 × 5 assisted Nordic', '3 × 5–6 slow Nordic'],
    cues: ['Straight line knees to ears.', 'Fall forward slowly for 3–5 s.', 'Catch yourself with your hands.'],
    faults: ['Bending at the hips: "hips forward" or go back to bridges.'],
    video: FITTOPLAY('basketball', 'Nordic hamstring, levels 1–3'),
  },
  {
    id: 'calf-straight',
    name: 'Single-leg calf raise, straight knee',
    kit: 'Heavy dumbbell in the same-side hand, step edge',
    bodyweight: 'Single-leg calf raise on a stair, 3-1-3 tempo',
    targets: ['achilles', 'power', 're'],
    rx: ['2 × 12 both legs, or 2 × 10 each leg', '3 × 10–12 each leg', '3 × 10 each leg, loaded', '3 × 8–10 each leg, heavy'],
    cues: ['Knee locked straight.', 'Up through the big toe, hold 1 s.', 'Lower for 3 s.'],
    faults: ['Rolling to the outer toes: press the big toe down.', 'Bouncing: slow 3-1-3.'],
    caution: "Heel pain (Sever's): do them on the flat floor, no drop below the step.",
    video: yt('gGo_AxzHBuw', 'The Rotherham NHS Foundation Trust'),
    guide: NHS_ANKLE_STRENGTH,
  },
  {
    id: 'calf-bent',
    name: 'Bent-knee calf raise (soleus)',
    kit: 'Seated with a heavy dumbbell on the knee, or wall-lean with a dumbbell',
    bodyweight: 'Bent-knee single-leg wall-lean calf raise',
    targets: ['achilles', 're'],
    rx: ['2 × 12 each leg', '3 × 12 each leg, light', '3 × 10–12 each leg, heavy', '3 × 8–10 each leg, heavy'],
    cues: ['Same knee bend all the way.', 'Slow: 3 s up, 1 s hold, 3 s down.'],
    video: yt('M5zL9EEoNx8', 'Elite Performance Institute'),
  },
  {
    id: 'pogo',
    name: 'Pogo hops',
    kit: 'Floor space',
    bodyweight: 'Same',
    targets: ['power', 'achilles', 're'],
    rx: ['2 × 10 easy, both feet', '3 × 12 crisp, both feet', '3 × 15 both feet, or 2 × 8 each leg', '3 × 10 each leg'],
    cues: ['Bounce off the balls of your feet like a stiff spring.', 'Quick, quiet: the floor is hot.', 'Do them fresh, before anything tiring.'],
    caution: 'Heel or shin pain: stop at once and tell the member of staff.',
    video: FITTOPLAY('american-football', 'Ankle jumps'),
  },
  {
    id: 'snap-down',
    name: 'Snap-down and stick',
    kit: 'Floor space',
    bodyweight: 'Same',
    targets: ['power'],
    rx: ['2 × 5 both feet', '3 × 5 both → one foot', '3 × 4 each leg mini-hop', '3 × 4 each leg lateral'],
    cues: ['Tall on your toes, then snap silently into a ski stance.', 'Freeze for 2 full seconds.', 'Knees over toes, hips back.'],
    video: yt('GZLyZCqF8BQ', 'Catalyst Athletics'),
  },
  {
    id: 'skater',
    name: 'Lateral skater hop and stick',
    kit: 'Floor space',
    bodyweight: 'Same',
    targets: ['power', 'strength'],
    rx: ['2 × 4 broad jump and stick', '2 × 4 each side', '3 × 5 each side', '3 × 4 each side, continuous'],
    cues: ['Push off, land soft on the outside leg.', 'Hold 2 s; knee over the 2nd toe.'],
    video: FITTOPLAY('field-hockey', 'Skating jump'),
  },
  {
    id: 'side-plank',
    name: 'Side plank → Copenhagen',
    kit: 'Mat (low bench for Copenhagen at L3–L4)',
    bodyweight: 'Side plank on knees, then feet',
    targets: ['strength'],
    rx: ['2 × 20 s each side (knees)', '2 × 30 s each side', '3 × 25 s each side (short Copenhagen)', '3 × 20–25 s each side (long Copenhagen)'],
    cues: ['Elbow under shoulder.', 'Hips high, body straight.', 'Breathe steadily.'],
    video: FITTOPLAY('basketball', 'Side plank and Copenhagen'),
  },
  {
    id: 'dead-bug',
    name: 'Dead bug / suitcase carry',
    kit: 'Mat; one kettlebell for the carry',
    bodyweight: 'Dead bug and slow high-knee march',
    targets: ['strength'],
    rx: ['2 × 8 each side', '2 × 10 each side + 2 × 20 m carry', '3 × 10 each side / 3 × 25 m carry', '3 × 30 m heavy carry'],
    cues: ['Lower back gently glued to the floor.', 'Carry: walk tall, shoulders level.'],
    video: yt('yd3ImJg0V4c', 'The Rotherham NHS Foundation Trust'),
  },
  {
    id: 'push-up',
    name: 'Push-up (neutral grip) and shoulder taps',
    kit: 'Floor and hex dumbbells (neutral wrists); dumbbell floor press at L3–L4',
    bodyweight: 'Incline push-up on a bench, then floor push-up, then shoulder taps',
    targets: ['strength'],
    rx: ['2 × 8–10 incline', '3 × 8–10', '3 × 8–10', '3 × 8–10 slow'],
    cues: ['Elbows about 45° from your ribs.', 'Body moves as one plank.'],
    caution: 'Sore wrists: grip hex dumbbells for a straight wrist (snowboarders especially).',
  },
  {
    id: 'row',
    name: 'Single-arm dumbbell row + farmer carry',
    kit: 'Bench and a dumbbell or kettlebell',
    bodyweight: 'Y-T-W raises lying face down, towel isometric row',
    targets: ['strength'],
    rx: ['2 × 10 each arm, light', '3 × 10 each arm', '3 × 8–10 each arm + 2 × 25 m carry', '3 × 8 heavy + carry'],
    cues: ['Flat back.', 'Pull the elbow to your back pocket, pause 1 s.'],
  },
  {
    id: 'tibialis',
    name: 'Wall tibialis raise + ankle rocks',
    kit: 'Wall',
    bodyweight: 'Same',
    targets: ['achilles'],
    rx: ['2 × 15–20 + 2 × 10 rocks each side', '2 × 15–20 + rocks', '2 × 20 + rocks', '2 × 20 + rocks'],
    cues: ['Hips on the wall, pull your toes up to your shins.', 'Ankle rock: heel glued down, knee past the toes.'],
    video: yt('RHWRxiBe1iU', 'Elite Performance Institute'),
    guide: NHS_ANKLE_ROM,
  },
  {
    id: 'wall-sit',
    name: 'Wall sit (or split-squat hold)',
    kit: 'A wall; or hold the bottom of a split squat',
    bodyweight: 'Same',
    targets: ['strength', 'patellar'],
    rx: ['3 × 20–30 s, gentle bend', '4 × 30–45 s', '5 × 45 s', '5 × 45–60 s, deeper bend if pain-free'],
    cues: ['Back flat on the wall, feet a stride out from it.', 'Slide down only as far as stays comfortable (about 60° to start).', 'Knees over your 2nd toes; breathe.'],
    caution: 'Knee pain above 3/10, or the knee is worse the next morning: hold higher and shorter next time.',
    guide: NHS_KNEE,
  },
  {
    id: 'bridge',
    name: 'Glute bridge (two legs → single leg)',
    kit: 'Mat (dumbbell on the hips optional)',
    bodyweight: 'Same',
    targets: ['strength'],
    rx: ['2 × 10–12, 2 s hold', '3 × 10', '3 × 8 each leg', '3 × 8 each leg, loaded'],
    cues: ['Squeeze glutes, ribs down.', 'Straight line knees to shoulders.'],
    video: yt('Xtz0x73Owfo', 'The Rotherham NHS Foundation Trust'),
  },
  {
    id: 'treadmill',
    name: 'Incline treadmill',
    kit: 'Treadmill, safety clip attached, fan on',
    bodyweight: 'Stair or hill power-hiking, or a brisk outdoor run',
    targets: ['vo2', 'lt', 're', 'speed'],
    rx: ['See the session', 'See the session', 'See the session', 'See the session'],
    cues: ['Clip on. Hands off the rails.', 'Tall, lean from the ankles, eyes forward.', 'Quiet landing under your hips.'],
    caution: 'Ages 11–12 and first-timers: a member of staff stays beside the console and sets the speed.',
    video: { url: 'https://dahlc.mayoclinic.org/2015/06/02/its-time-to-let-go/', publisher: 'Mayo Clinic Healthy Living Center (incline walking, hands off the rails)', adFree: true },
  },
];

export const exercise = (id: string): Exercise => {
  const e = EXERCISES.find((x) => x.id === id);
  if (!e) throw new Error(`unknown exercise ${id}`);
  return e;
};

/** The 5-minute RAMP warm-up every card starts with (dynamic only; no long static stretches before). */
export const WARM_UP = {
  title: 'Warm-up (5 min): Raise, Activate, Mobilise, Potentiate',
  steps: [
    '1½ min: jog, skips or brisk incline walk until you breathe a bit harder.',
    '2 min: ankle rocks (8 each side), world’s greatest stretch (4 each side), glute bridges (8), leg swings (8 each side).',
    '1½ min: 2 × 5 pogo hops or snap-downs, and one light practice set of your first exercise.',
  ],
  video: yt('8dIHS_UVfQ4', 'Coach Jay Johnson (leg swings and lunge matrix)'),
};

/** The 2-minute wind-down every card ends with. */
export const WIND_DOWN = {
  title: 'Wind-down (2 min)',
  steps: ['Put the kit back; check the weights.', '60 s slow breathing or an easy walk, then a drink.', 'Log it: how hard was it (0–10), and did anything hurt?', 'Optional: 30 s calf or hip-flexor stretch.'],
};

/** Read before every session (shown on screen and printed on every card). */
export const SAFETY = [
  'This is information to help you train, not medical advice. For a demonstration, please ask a member of staff.',
  'Never train in the gym without a member of staff present. Treadmills: safety clip on, hands off the rails.',
  'Stop and tell the member of staff if you feel sharp pain, a pop, dizziness, chest pain or unusual breathlessness.',
  'Pain rules: muscle ache is fine. Growth-plate pain (below the kneecap or at the back of the heel) must stay at 2/10 or less, during and the next morning. Pinpoint bone pain, any amount: stop running and jumping and tell the coach.',
  'Effort, not weight: pick a load that leaves the reps in the tank the card asks for. Never lift to failure, never test your maximum.',
];

export type CardLetter = 'E' | 'A' | 'S' | 'X' | 'H';

export interface WorkoutItem {
  ex: string;
  /** Overrides the level prescription (treadmill sets). */
  text?: string;
}

export interface WorkoutBlock {
  title: string;
  minutes: number;
  gym: WorkoutItem[];
  /** Bodyweight-only version of the block (defaults to the same exercises done bodyweight). */
  bodyweight?: WorkoutItem[];
  note?: string;
}

export interface Workout {
  id: string;
  card: CardLetter;
  /** Tiers this workout is printed for (1 Base, 2 Mid, 3 Summit). */
  tiers: (1 | 2 | 3)[];
  title: string;
  minutes: number;
  goal: string;
  sport?: 'ski' | 'snowboard';
  /** Qualities a completed session counts as a stimulus for (Winter Form). */
  qualities: Quality[];
  blocks: WorkoutBlock[];
  needsTreadmill?: boolean;
  /** Youngest year group allowed (e.g. treadmill threshold climbs are for ages 15–18). */
  minYear?: number;
  maxPerWeek?: number;
  /** Knee care only: offered only when the runner has Knee care switched on (no-running Engine cards). */
  kneeOnly?: boolean;
  /** A warm-up that replaces the standard one (Knee care: no hops). */
  warmUp?: string[];
  /** From the research pack. */
  source: string;
}

const pogos: WorkoutItem = { ex: 'pogo' };

export const WORKOUTS: Workout[] = [
  // ------------------------------------------------------------------ E: Engine (incline treadmill)
  {
    id: 'E-base',
    card: 'E',
    tiers: [1],
    title: 'Base Engine: incline walk–jog',
    minutes: 26,
    goal: 'Aerobic base with little impact: brisk incline walking with easy jogs.',
    qualities: ['vo2', 'lt', 're', 'power', 'achilles'],
    needsTreadmill: true,
    blocks: [
      { title: 'Spring primer', minutes: 3, gym: [pogos], note: 'Fresh, before the belt (springs fade fastest in winter).' },
      {
        title: 'Treadmill (22 min)',
        minutes: 22,
        gym: [{ ex: 'treadmill', text: '4 min walk at 1% (4.5–5.5 km/h) · 5 × [2 min brisk walk at 8%, 5.5 km/h + 1 min easy jog at 3%, 7.5 km/h] · 3 min walk at 0%' }],
        bodyweight: [{ ex: 'treadmill', text: 'Stairs: 5 × [2 min brisk stair or hill walking + 1 min easy jog on the flat]' }],
        note: 'Effort 3–4 out of 10: you can talk in sentences. Calves tight or reaching for the rails: drop the walk to 6%.',
      },
    ],
    source: 'Incline treadmill session 1 (beginner, ages 11–14)',
  },
  {
    id: 'E-form',
    card: 'E',
    tiers: [1, 2],
    title: 'Form Primer: quick quiet steps',
    minutes: 23,
    goal: 'Teach good running form on a gentle hill: tall, quick, quiet.',
    qualities: ['vo2', 're', 'power', 'speed', 'achilles'],
    needsTreadmill: true,
    blocks: [
      { title: 'Spring primer', minutes: 3, gym: [pogos] },
      {
        title: 'Treadmill (20 min)',
        minutes: 20,
        gym: [{ ex: 'treadmill', text: '5 min at 1% (walk 4.5 → jog 7.0 km/h) · 6 × [45 s form pick-up at 5%, 9.0 km/h + 75 s easy at 4%, 8.0 km/h] · 3 min walk at 0%' }],
        bodyweight: [{ ex: 'treadmill', text: 'Outdoors or corridor: 6 × [45 s relaxed fast running + 75 s walk]' }],
        note: 'Cue: eyes forward, elbows at 90°, quiet landing under your hips. Do not run on your toes on purpose.',
      },
    ],
    source: 'Incline treadmill session 2 (form primer)',
  },
  {
    id: 'E-pyramid',
    card: 'E',
    tiers: [2],
    title: 'Hill Pyramid',
    minutes: 30,
    goal: 'Steady aerobic running on a hill pyramid: slow the belt as the hill rises.',
    qualities: ['vo2', 'lt', 're', 'speed', 'power', 'achilles'],
    needsTreadmill: true,
    blocks: [
      { title: 'Spring primer', minutes: 3, gym: [pogos] },
      {
        title: 'Treadmill (26 min)',
        minutes: 26,
        gym: [{ ex: 'treadmill', text: '5 min jog at 1% (8.0–8.5 km/h) · 4 min at 3% (9.5–10) → 5 min at 5% (9.5) → 4 min at 6% (9.0) → 5 min at 4% (9.5–10) · 3 min easy at 0%' }],
        bodyweight: [{ ex: 'treadmill', text: '25 min steady run on rolling ground, walking the steepest bits' }],
        note: 'Effort 4–5: short sentences. Fan on.',
      },
    ],
    source: 'Incline treadmill session 3 (intermediate, ages 13–16)',
  },
  {
    id: 'E-cadence',
    card: 'E',
    tiers: [2],
    title: 'Cadence Hills',
    minutes: 28,
    goal: 'Quicker turnover and hip drive on short hill surges.',
    qualities: ['vo2', 'lt', 're', 'speed', 'power', 'achilles'],
    needsTreadmill: true,
    blocks: [
      { title: 'Spring primer', minutes: 3, gym: [pogos] },
      {
        title: 'Treadmill (25 min)',
        minutes: 25,
        gym: [{ ex: 'treadmill', text: '6 min jog at 1% (8.5–9.0) · 6 × [60 s surge at 6%, 11.5 km/h + 90 s easy at 4%, 10.5 km/h] · 4 min easy 7.5 → 4.5 km/h' }],
        bodyweight: [{ ex: 'treadmill', text: 'Outdoor hill: 6 × 60 s brisk uphill, jog down' }],
        note: 'Effort 6–7. Steps a little quicker than usual; push back through the hips, stay tall.',
      },
    ],
    source: 'Incline treadmill session 4 (intermediate)',
  },
  {
    id: 'E-threshold',
    card: 'E',
    tiers: [3],
    title: 'Threshold Climbs',
    minutes: 33,
    goal: 'Threshold (comfortably hard) running uphill: keeps your race engine without pounding the knees.',
    qualities: ['vo2', 'lt', 're', 'speed', 'power', 'achilles'],
    needsTreadmill: true,
    minYear: 11,
    blocks: [
      { title: 'Spring primer', minutes: 3, gym: [pogos] },
      {
        title: 'Treadmill (30 min)',
        minutes: 30,
        gym: [{ ex: 'treadmill', text: '6 min at 1% (9.5–10.5) · 3 × [5 min at 4%, 12.0 km/h or 5%, 11.5 km/h + 2 min easy at 1%, 8.5] · 5 min easy' }],
        bodyweight: [{ ex: 'treadmill', text: '3 × 5 min comfortably hard on a long hill, 2 min easy between' }],
        note: 'Effort 7: rhythmic breathing, a few words at a time. Adjust speed ±0.5 km/h to stay there.',
      },
    ],
    source: 'Incline treadmill session 5 (advanced, ages 15–18)',
  },
  {
    id: 'E-repeats',
    card: 'E',
    tiers: [3],
    title: 'Hill Repeats',
    minutes: 31,
    goal: 'Strong hill reps for top-end aerobic power. Once a week at most.',
    qualities: ['vo2', 'lt', 're', 'speed', 'power', 'achilles'],
    needsTreadmill: true,
    minYear: 11,
    maxPerWeek: 1,
    blocks: [
      { title: 'Spring primer', minutes: 3, gym: [pogos] },
      {
        title: 'Treadmill (28 min)',
        minutes: 28,
        gym: [{ ex: 'treadmill', text: '6 min at 1% (10.0 + 2 × 20 s pick-ups) · 6 × [90 s at 6%, 13.0 km/h or 8%, 12.5 + 2 min easy walk/jog at 1%] · 3 min walk' }],
        bodyweight: [{ ex: 'treadmill', text: 'Outdoor hill: 6 × 90 s strong uphill, walk down' }],
        note: 'Effort 8. Strong arms, full hip extension. Skip if your Achilles or shins are sore.',
      },
    ],
    source: 'Incline treadmill session 6 (advanced, competitive)',
  },
  // Knee care Engine (Dec 2026): no running and no hops. Steep incline walking keeps the aerobic engine and the
  // uphill legs a trail runner needs with a fraction of running's impact. Offered only with Knee care on.
  {
    id: 'E-hike',
    card: 'E',
    tiers: [1, 2, 3],
    title: 'Knee Care Engine: incline hike intervals',
    minutes: 38,
    goal: 'Aerobic engine and uphill legs with no running: brisk walking up a steep belt.',
    qualities: ['vo2', 'lt', 're'],
    needsTreadmill: true,
    kneeOnly: true,
    blocks: [
      {
        title: 'Treadmill (38 min)',
        minutes: 38,
        gym: [{ ex: 'treadmill', text: '5 min walk at 1% (4.5–5.0 km/h) · 5 × [4 min brisk walk at 10%, 5.0 km/h + 2 min easy walk at 1%, 4.5 km/h] · 3 min walk at 0%' }],
        bodyweight: [{ ex: 'treadmill', text: 'Bike or cross-trainer: 5 min easy · 5 × [4 min comfortably hard + 2 min easy] · 3 min easy' }],
        note: 'Effort 5–6: breathing harder, still able to say a sentence. Hands off the rails: if you need them, lower the incline (start at 6–8%). No jogging on this card.',
      },
    ],
    source: 'Incline treadmill research pack (walking at 8–15%), Knee care version',
  },
  {
    id: 'E-hike-steady',
    card: 'E',
    tiers: [1, 2, 3],
    title: 'Knee Care Engine: steady climb',
    minutes: 30,
    goal: 'Easy, steady aerobic time: a long uphill walk you could talk through.',
    qualities: ['vo2', 're'],
    needsTreadmill: true,
    kneeOnly: true,
    blocks: [
      {
        title: 'Treadmill (30 min)',
        minutes: 30,
        gym: [{ ex: 'treadmill', text: '5 min walk at 1% (4.5–5.0 km/h) · 22 min steady walk at 8%, 5.0 km/h · 3 min walk at 0%' }],
        bodyweight: [{ ex: 'treadmill', text: 'Bike or cross-trainer: 25–30 min easy, conversational' }],
        note: 'Effort 3–4: you can talk in full sentences. Add 2–3 minutes a week only if the knee was quiet the next morning.',
      },
    ],
    source: 'Incline treadmill research pack, Knee care version',
  },
  // ------------------------------------------------------------------ A: Armour (strength and tendons)
  {
    id: 'A-growth',
    card: 'A',
    tiers: [1],
    title: 'Growth-Smart Foundation',
    minutes: 22,
    goal: 'Balance, landing and joint-friendly strength for growing bodies. No heavy loads on the spine.',
    qualities: ['strength', 'power', 'achilles'],
    blocks: [
      { title: 'Hops and balance', minutes: 4, gym: [{ ex: 'pogo', text: 'Line hops forward/back and side to side: 2 × 10' }, { ex: 'snap-down' }], note: "Growth-plate pain above 2/10 (knee or heel): skip the hops, do extra balance." },
      { title: 'Movement (2–3 rounds)', minutes: 7, gym: [{ ex: 'squat', text: 'Light goblet squat to a box: 2–3 × 10' }, { ex: 'bridge' }] },
      { title: 'Calves, push, trunk (2 rounds)', minutes: 4, gym: [{ ex: 'calf-straight', text: 'Flat-floor calf raises, two legs then one: 2 × 12' }, { ex: 'push-up' }, { ex: 'dead-bug' }] },
    ],
    source: 'Strength session 7 (pre- and circa-PHV)',
  },
  {
    id: 'A-engine',
    card: 'A',
    tiers: [2, 3],
    title: 'Running Economy & Achilles',
    minutes: 27,
    goal: 'Leg strength and a stiff, springy Achilles: the two things skiing does not give you.',
    qualities: ['strength', 'achilles', 'patellar', 'power', 're'],
    blocks: [
      { title: 'Springs (fresh)', minutes: 4, gym: [pogos] },
      { title: 'Main pair (3 rounds)', minutes: 10, gym: [{ ex: 'squat' }, { ex: 'row' }] },
      { title: 'Resilience pair (2–3 rounds)', minutes: 6, gym: [{ ex: 'calf-straight' }, { ex: 'dead-bug' }], note: 'Full 3-second lowering on the calves: that is the tendon work.' },
    ],
    source: 'Strength session 1',
  },
  {
    id: 'A-posterior',
    card: 'A',
    tiers: [2, 3],
    title: 'Hamstrings & Hips',
    minutes: 28,
    goal: 'Hamstring protection, hip and knee control, and the soleus.',
    qualities: ['strength', 'achilles', 'power'],
    blocks: [
      { title: 'Landing', minutes: 4, gym: [{ ex: 'skater' }] },
      { title: 'Main pair (3 rounds)', minutes: 10, gym: [{ ex: 'rdl' }, { ex: 'push-up' }] },
      { title: 'Hamstring & soleus (2–3 rounds)', minutes: 7, gym: [{ ex: 'leg-curl' }, { ex: 'calf-bent' }], note: 'L3–L4: swap one round of leg curls for 2 × 5 Nordics.' },
    ],
    source: 'Strength session 2',
  },
  {
    id: 'A-hills',
    card: 'A',
    tiers: [3],
    title: 'Hill Legs: up and down',
    minutes: 28,
    goal: 'Uphill drive and downhill braking for steep trails.',
    qualities: ['strength', 'patellar', 'achilles', 'power'],
    blocks: [
      { title: 'Hill pair (3 rounds)', minutes: 10, gym: [{ ex: 'step-up' }, { ex: 'step-down' }], note: 'Stop the step-downs if the knee hurts above 2/10.' },
      { title: 'Braking pair (2–3 rounds)', minutes: 7, gym: [{ ex: 'split-squat' }, { ex: 'leg-extension' }] },
      { title: 'Uphill finisher (2 rounds)', minutes: 4, gym: [{ ex: 'treadmill', text: 'Power-hike 2 × 60 s at 10–12%, hands off the rails (or heavy bent-knee calf raises)' }, { ex: 'side-plank' }] },
    ],
    source: 'Strength session 3',
  },
  {
    id: 'A-elastic',
    card: 'A',
    tiers: [2, 3],
    title: 'Elastic Power & Feet',
    minutes: 25,
    goal: 'Springy feet and ankles, hip and trunk control. Leave feeling springy, not tired.',
    qualities: ['power', 'achilles', 're', 'strength'],
    blocks: [
      { title: 'Jumps (fresh, full rest)', minutes: 8, gym: [{ ex: 'skater', text: 'Broad jump and stick: 3 × 4 (L3–L4: hop-hop-stick 3 × 3 each leg)' }, pogos] },
      { title: 'Control (2–3 rounds)', minutes: 6, gym: [{ ex: 'squat', text: 'Single-leg squat to your box height: 2–3 × 6 each leg' }, { ex: 'side-plank' }] },
      { title: 'Feet (2 rounds)', minutes: 4, gym: [{ ex: 'tibialis' }] },
    ],
    source: 'Strength session 4',
  },
  // ------------------------------------------------------------------ S: Ski Fix (winter maintenance)
  {
    id: 'S-ski',
    card: 'S',
    tiers: [1, 2, 3],
    sport: 'ski',
    title: 'Ski Fix: skier',
    minutes: 27,
    goal: 'Keep running strength and the Achilles that ski boots switch off, plus knee (ACL) and back protection.',
    qualities: ['strength', 'achilles', 'patellar', 'power'],
    blocks: [
      { title: 'Knee and Achilles springs', minutes: 4, gym: [{ ex: 'skater' }, { ex: 'pogo', text: 'Low pogos: 2 × 15' }], note: 'Both sides equally: compare left and right.' },
      { title: 'ACL and force pair (2–3 rounds)', minutes: 9, gym: [{ ex: 'squat', text: 'One set fewer than usual (spare the ski legs)' }, { ex: 'nordic' }], bodyweight: [{ ex: 'squat', text: 'Single-leg squat to a box: 2 × 6–8 each leg' }, { ex: 'nordic' }] },
      { title: 'Boot shield and core (2–3 rounds)', minutes: 7, gym: [{ ex: 'calf-straight', text: 'First round straight-knee' }, { ex: 'calf-bent', text: 'Other rounds bent-knee' }, { ex: 'dead-bug' }] },
    ],
    source: 'Strength session 5 (winter, alpine skiers)',
  },
  {
    id: 'S-board',
    card: 'S',
    tiers: [1, 2, 3],
    sport: 'snowboard',
    title: 'Ski Fix: snowboarder',
    minutes: 28,
    goal: 'Running strength and Achilles, both legs evened up, and wrists and shoulders ready for falls.',
    qualities: ['strength', 'achilles', 'power'],
    blocks: [
      { title: 'Landing and springs', minutes: 4, gym: [{ ex: 'snap-down', text: 'Squat jump to soft landing: 2 × 5' }, { ex: 'pogo', text: 'Low pogos: 2 × 15' }], note: 'Wrist guards and a helmet on the snow, always.' },
      { title: 'Symmetry and shoulder pair (3 rounds)', minutes: 10, gym: [{ ex: 'split-squat', text: 'Start on your FRONT snowboard leg' }, { ex: 'push-up' }] },
      { title: 'Wrists, upper back, ankles (2–3 rounds)', minutes: 7, gym: [{ ex: 'row' }, { ex: 'calf-straight' }, { ex: 'tibialis' }] },
    ],
    source: 'Strength session 6 (winter, snowboarders)',
  },
  // ------------------------------------------------------------------ X: Express (20 minutes)
  {
    id: 'X-express',
    card: 'X',
    tiers: [1, 2, 3],
    title: 'Express 20',
    minutes: 20,
    goal: 'The minimum dose that still counts: strength, hamstrings and Achilles in 20 minutes.',
    qualities: ['strength', 'achilles', 'power'],
    blocks: [
      { title: 'Main pair (2–3 rounds)', minutes: 8, gym: [{ ex: 'squat' }, { ex: 'rdl' }], bodyweight: [{ ex: 'split-squat' }, { ex: 'bridge', text: 'Single-leg long-lever bridge: 3 × 8–10 each leg' }] },
      { title: 'Calf, push, plank (2 rounds)', minutes: 6, gym: [{ ex: 'calf-straight', text: 'Round 1 straight-knee, round 2 bent-knee' }, { ex: 'push-up' }, { ex: 'side-plank' }] },
    ],
    source: 'Strength session 8 (express)',
  },
  // ------------------------------------------------------------------ H: Holiday Express (bodyweight, home)
  {
    id: 'H-home',
    card: 'H',
    tiers: [1, 2, 3],
    title: 'Holiday Express (no kit)',
    minutes: 25,
    goal: 'At home, no equipment: legs, Achilles and springs, plus an easy run if you can get outside.',
    qualities: ['strength', 'achilles', 'power'],
    blocks: [
      { title: 'Springs', minutes: 3, gym: [pogos] },
      { title: 'Legs (3 rounds)', minutes: 8, gym: [{ ex: 'split-squat' }, { ex: 'bridge' }] },
      { title: 'Achilles and core (2 rounds)', minutes: 6, gym: [{ ex: 'calf-straight', text: 'On a stair, slow 3-1-3' }, { ex: 'calf-bent' }, { ex: 'side-plank' }] },
      { title: 'Optional run', minutes: 0, gym: [{ ex: 'treadmill', text: '15–25 min easy run outside with 4 × 20 s strides (log it as a run too)' }], note: 'Only in daylight, somewhere safe, and tell a parent where you are going.' },
    ],
    source: 'Strength session 8, bodyweight version, plus the optional running bridge',
  },
];

export const workout = (id: string): Workout | undefined => WORKOUTS.find((w) => w.id === id);

/** The prescription for one item at a level, in the gym or bodyweight only. */
export function itemText(item: WorkoutItem, level: Level, bodyweight: boolean): { name: string; rx: string } {
  const e = exercise(item.ex);
  const bw = bodyweight && e.bodyweight !== 'Same' ? e.bodyweight : e.name;
  const levelRx = `${e.rx[level - 1]} · ${EFFORT[level]}`;
  if (item.text) {
    // A note that already states sets × reps (or a treadmill set) stands alone; otherwise the runner's own
    // level prescription follows it.
    const complete = item.ex === 'treadmill' || /\d\s*×\s*\d/.test(item.text);
    return { name: bodyweight && item.ex !== 'treadmill' && e.bodyweight !== 'Same' ? `${e.name} (${e.bodyweight})` : e.name, rx: complete ? item.text : `${item.text}: ${levelRx}` };
  }
  return { name: bw, rx: levelRx };
}

// ------------------------------------------------------------------ Knee care (Dec 2026)
// For a runner whose knees are sore or who is worried about impact. Not a rehab programme and not a diagnosis:
// it takes the impact out (no hops, jumps or running) and keeps the strength, so the knee gets stronger, not
// more fragile. Pain rule: up to 3/10 during that settles quickly is OK; worse the next morning means easier.

/** Hops, jumps and landings: each becomes a wall sit in Knee care. */
const IMPACT = new Set(['pogo', 'snap-down', 'skater']);
/** Cards left out in Knee care: step-downs and jumps (A-hills), jump-led elastic work (A-elastic). */
export const KNEE_CARE_SKIP = new Set(['A-hills', 'A-elastic']);
/** Exercises done to a pain-free depth in Knee care. */
const BENT_KNEE = new Set(['squat', 'split-squat']);

export const KNEE_CARE_WARM_UP = [
  '1½ min: brisk walk or easy bike until you breathe a bit harder.',
  '2 min: ankle rocks (8 each side), glute bridges (8), leg swings (8 each side), straight-leg raises (5 each side).',
  '1½ min: a 20 s wall sit at a gentle bend, and one light practice set of your first exercise.',
];

/** The Knee care rules, shown with the switch and on every Knee care suggestion. */
export const KNEE_CARE_RULES = [
  'No hops, jumps or running: holds and incline walking instead. You still get stronger, which is what protects knees.',
  'The 24-hour rule: a little discomfort (up to 3 out of 10) is OK if it settles quickly. If the knee is stiffer or sorer the next morning, make the next session easier.',
  'Stop and see a doctor or physio if the knee swells, locks or catches, gives way, hurts at night, or makes you limp.',
];

/** A workout with the impact taken out (no-op for the Knee care Engine cards). */
export function kneeSafe(w: Workout): Workout {
  if (w.kneeOnly) return w;
  const swap = (items: WorkoutItem[]): WorkoutItem[] => {
    const out: WorkoutItem[] = [];
    for (const it of items) {
      if (IMPACT.has(it.ex)) {
        if (out[out.length - 1]?.ex !== 'wall-sit') out.push({ ex: 'wall-sit' });
      } else if (BENT_KNEE.has(it.ex)) {
        out.push({ ex: it.ex, text: it.text ? `${it.text} (pain-free depth only)` : 'To a pain-free depth (a high box is fine)' });
      } else out.push(it);
    }
    return out;
  };
  const blocks = w.blocks
    .filter((b) => b.minutes > 0 || !b.gym.some((it) => it.ex === 'treadmill'))
    .map((b) => {
      const allImpact = b.gym.every((it) => IMPACT.has(it.ex));
      const changed = b.gym.some((it) => IMPACT.has(it.ex));
      return {
        ...b,
        title: allImpact ? 'Knee armour holds' : b.title,
        gym: swap(b.gym),
        ...(b.bodyweight ? { bodyweight: swap(b.bodyweight) } : {}),
        ...(changed ? { note: 'Knee care: a wall sit instead of hops. Pain-free depth only.' } : {}),
      };
    });
  return { ...w, title: `${w.title} (Knee care)`, blocks, qualities: w.qualities.filter((q) => q !== 'power'), warmUp: KNEE_CARE_WARM_UP };
}
