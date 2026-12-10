# Tasuki Cards Winter Coach: context pack for a research/design review

Web app (React + TypeScript, Vite, offline single file + Firebase website with school Microsoft sign-in). UK ICO Children's Code applies. Below: the design decisions, then the code for the workout library, the recommender, the decay model, and the pupil screens. Goal of the review: make winter training sessions intrinsically motivating for 11-18 year olds training alone or with a non-coaching staff member present, not just a logging exercise.

## Design decisions (from DECISIONS.md)
## White Season (Dec 2026)

The coach's Winter Mode build prompt (26 Nov 2026): from 7 Dec to 11 Apr the squad skis and keeps fit with two 20–30 minute gym sessions a week from laminated cards, logged on a paper Gym Log sheet (term) or a Microsoft Form (holidays). Engine `src/engine/white.ts` (season, credit, week status, thaw, Winter Shield, team board, badges, radar), `src/engine/gymSheet.ts`, `src/engine/weeklyPost.ts`; imports `src/engine/parse/gymLine.ts` (sheet block, `# summit`, `# freeze:`) and `src/engine/parse/gymForm.ts` (Form CSV); pages `EkidenPage`, `RadarPage`, `settings/WhiteSeasonTab`, the Gym Log sheet in the Print Studio, and the White Season panel on the athlete page.

**Config version and migration.** The spec's `winter:` block is merged into the existing `config.winter` (which still holds the 17 Nov Winter Mode constants), with the season calendar under `config.winter.season` and a switch `winter.whiteEnabled`. On load, a store whose newest version has no season gets one new version, "White Season 2026–27: gym streak, Winter Shield, Winter Ekiden board (gym sessions never change a rating)" (`whiteMigration`, marker `white-season-2026-12`), once. Stored versions from before it read as `whiteEnabled: false`, so their ratings reproduce. Every constant is editable in **Settings → White Season** (each save is a new config version; changing km per session asks for confirmation and says how far the tasuki would jump). The winter roster is stored on the athletes, not in the config.

**Data**
- `Performance.kind = 'gym_session'` with `gym: { card, tier?, hurt, holiday }`, source `sheet`, `form` or `coach`, raw text kept. **No verification step**: gym sessions never feed a rating, so they are stored `verified: true`. `counts()` (the gate every rating, PB, cap, badge, prediction and the ordinary streak uses) now excludes them, so they cannot leak into any of those; the White engine reads them with `isGymSession`. They are left out of the Career Vault list and Home's recent results (the White Season panel lists them).
- `Athlete.winterProgramme` is optional: absent means active Y7–Y13 on, Staff (and inactive runners) off, so no data migration is needed. Bulk toggles in Settings → White Season. `Athlete.summitPass = { date }`.
- `Participation.freezeKind`: `coach`, `self_rf`, `medical`. Freezes store no reason, anywhere (the import, the dialog and the type have no field for one). A freeze stored before White Season reads as `coach`. Ids are deterministic (`rf-<athlete>-<week>`, `freeze-medical-…`), so re-importing adds nothing.

**Week rules (choices where the prompt left room)**
## Winter Coach (Dec 2026)

The coach asked for a self-contained, science-backed winter coach for pupils: know how each stat fades, a suggested workout every gym visit matched to level, speed, armour and sport, bodyweight versions, demonstrations, warm-ups, rest built in, reminders, celebrations when stats rise and a (non-shaming) sting when they fall, a tutorial, pupil logging with the coach able to query anyone he does not trust, and a gym desk for staff. Evidence: the coach's research pack (four Gemini Deep Research reports, Dec 2026: detraining and maintenance; youth strength training with simple kit; incline treadmill science; training load without heart rate and ethical habit design; plus a vetted demonstration-video library), cross-checked against *Strength and Conditioning for Young Athletes* (Lloyd & Oliver: strength and power 2–3×/week; children detrain quickly), *Training for the Uphill Athlete* (treadmills give no downhill braking, so descending relies on the step-down card), *Training Young Distance Runners* (girls benefit from extra strength work) and *Daniels' Running Formula*. *Endure* and *The Happy Runner* informed tone, not numbers. Code: `src/engine/winterCoach/` (library, form, plan, athlete, logs; tested), `src/ui/pupil/train/`, `src/ui/pages/GymDeskPage.tsx`, `src/ui/coach/TrainInbox.tsx`, `src/ui/cards/WorkoutCards.tsx`.

**Winter Form (the "stats deteriorate" model).** The report's lagged, floor-bounded daily exponential, implemented as given: per quality (VO2max, threshold, running economy, strength, reactive power, Achilles, knee tendon, 3–5 km speed) a lag, a decay constant, and the level it settles at with no training, with skiing or snowboarding only, or with the minimum effective dose; youth VO2max/threshold decay ×1.25; pre-PHV strength/power ×1.5 with a 10-day lag; retraining time constants (VO2max 18 d, strength 16 d, Achilles 55 d from the report; threshold 18, economy 28, power 20, knee tendon 42, speed 21 d assumed from its retraining section). Choices:
- The runner is at 100% of their autumn level on the season's first day, and the lag runs from the last day the minimum dose was met, so one session a week does not hold a quality that needs two (pre-PHV strength: Faigenbaum 2009). With skiing or snowboarding as background activity, one hard session a week holds VO2max (Rønnestad 2014); threshold still needs two. Intensity matters: a session felt below 5/10 does not count for VO2max, below 6 not for threshold or speed (Hickson 1985).
- Checked against the report: no training loses ~23% Achilles stiffness in 4 weeks and ~14% VO2max in 8; skiing alone keeps the knee tendon but not the Achilles (the "spring tendon trap", flagged when strength runs >0.15 ahead of the Achilles); two short sessions a week plus skiing hold every quality ≥94% except threshold, which slips to ~92% unless a second aerobic session is added (the report: one interval session a week still lets threshold slip 4–5%). The app says so rather than hiding it.
- **Card ratings never change.** Winter Form is shown beside each stat as rating × the fitness kept (ratings are age-graded speed, so 95% of the fitness ≈ 95% of the rating), with "keep it up" and "stop now" forecasts and a spring forecast. It is labelled an estimate; the spring time trial is the real test.
- **Treadmill test reset:** a treadmill trial of 2–3.5 km at ≥0.5% incline and effort 8+ re-anchors speed, VO2max and threshold from its 5 km equivalent (Riegel k 1.06 for Y11+, 1.075 younger; credited 2% because treadmill trials run slow, Miller 2019) against the runner's 5 km before the season, up to 115% ("faster than the model expected"). It reaches the card itself only through the existing coach-approved treadmill route.

**Workouts.** The White Season card letters are the workout families, so the app, the laminated pack and the Gym Log sheet share one code: E Engine (the six incline treadmill sessions, each opening with pogos because springs and the Achilles fade fastest), A Armour (strength sessions 1–4 and the growth-smart session 7), S Ski Fix (sessions 5 skier / 6 snowboarder), X Express (session 8), H Holiday Express (bodyweight at home, plus an optional run). Tier 1 Base / 2 Mid / 3 Summit = training level L1 / L2–L3 / L4. Level from the 3-plate screen (median plate; the lowest plate caps jumps), capped by maturity (pre-PHV L2, circa L3) and Y7–8 at L2; with no screen, Y7–8 L1 and older L2. Summit needs a Summit pass. Engine tier from the 5 km prediction (>27 min base, 21–27 mid, <21 summit for Y11+ with a pass) — the treadmill report's ability bands. Effort is never a weight: OMNI-RES for L1, reps in reserve above, never to failure (the report's dual-anchor system). Every exercise has a bodyweight version, cues, faults, cautions and (all but two) a demonstration link.

**Demonstration links.** From the curated library: Fittoplay (OSTRC/IOC, ad-free) and NHS sheets first; YouTube clips open in the privacy-enhanced embed player (`youtube-nocookie.com/embed`, no sidebar or comments, though adverts are possible and labelled). The report's preferred route, YouTube Player for Education, needs Google Classroom/Canvas, which the school does not use; that is noted for the DSL. Every exercise also says "for a demonstration, please ask a member of staff".

**Today's suggestion.** Two sessions a week: one Engine card and one strength card (S for skiers and snowboarders, A otherwise; pre-PHV runners get strength twice). The missing family this week comes first; if both or neither, the one whose qualities have slipped most. No strength two days running. Holidays and "no equipment" → H/X cards. Readiness check-in (sleep under 8 h, exam week, sore legs) → the easier version with no penalty (report: load layer 4). Rest is suggested after the weekly cap, after a session today, at 5+ sessions in 7 days, or Foster monotony > 2.0 with 4+ sessions (report: monotony and strain replace the discredited ACWR). Anything that hurt in the last 7 days brings up the pain rules (growth plates ≤2/10 during and next morning; pinpoint bone pain: stop). The runner can always choose another card (autonomy).

**Habit design (report part B, applied).** Weekly target with rest built in, not a daily streak; an endowed check-in step in the week's progress; Winter Form rises are celebrated (sound, buzz, "Woohoo!"); a fall shows as frost with "one session this week thaws it" and "your card rating is safe" — loss as information, never blame (the coach's choice of the options offered). No public rankings, no random rewards. The 4-step tutorial shows once and can be reopened.

**Logging and trust.** Pupils log in the app (`trainlog`, every field checked by the database rules; 25 new rule checks, 83 in all, pass on the emulator). Gym staff — a separate list the head coach keeps in the account menu, never coaches — credit runners from the gym desk; coaches can use the desk directly (and in the offline file). A coach's device saves logs as soon as it sees them for trusted runners (the default); runners set to "check each log" (Edit details) wait on Home, where the coach can ask for evidence and the pupil can reply in the app. Saved logs are gym sessions (`source: 'app'`), so they count for White Season exactly like the paper sheet, and never feed a rating. A run outside is card R.

**Reminders** (approved by the head coach, 2 Dec 2026). The three existing opt-in slots carry Winter Coach wording in White Season: at most one nudge on a chosen day, none once the week is kept or a log is waiting, none after three quiet weeks (backoff), and the loss shown as information ("Your Endurance is set to slip from 74 to 72 without training. Today's card: A2 …"). No night or school-hour sends (the schedule).

**Pupils' copy.** Each runner's Winter Form numbers and their last 14 days of sessions as date and card (no effort, "!", freezes or frost) are now published, so their own phone can suggest the next card. Trust settings stay coach-only.

**Laminated pack.** Print Studio → Workout cards: a cover (tiers, codes, safety) and one A4 page per card with the gym and no-equipment versions side by side and sets × reps per tier. The print check now covers it (19/19).

## Open questions for the coach

## src/engine/winterCoach/library.ts
```ts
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
```

## src/engine/winterCoach/plan.ts
```ts
// The Winter Coach's suggestion: which card to do today, at what level, and why. Pure.
// Rules from the research pack (Dec 2026): two short sessions a week keep fitness if the intensity stays
// (Hickson; Spiering 2021): one Engine (incline treadmill: aerobic + springs) and one strength/tendon card (A, or
// S for skiers and snowboarders). Pre-PHV runners need strength twice a week (Faigenbaum 2009). Strength sessions
// 48 h apart. Level from the 3-plate screen (lowest plate caps the jumps), capped by maturity; tier 3 (Summit)
// needs a Summit pass. Readiness: short sleep, exams or soreness → an easier option with no penalty. Pain rules
// override everything. Load: Foster's monotony (> 2.0) and more than 4 sessions in 7 days → a rest suggestion.
import type { ISODate } from '../../types';
import { addDays, daysBetween } from '../dates';
import { WORKOUTS, type CardLetter, type Level, type Workout } from './library';
import { QUALITIES, type FormState, type Maturity, type Quality, type Sport } from './form';

export interface PlanAthlete {
  yearGroup: string;
  sex: 'M' | 'F';
  summitPass?: boolean;
  /** ARM plate levels (0–5) when tested: ankle, calf, control. */
  plates?: { ankle?: number; calf?: number; control?: number };
  /** Predicted 5 km (seconds) when known. */
  fiveKSec?: number;
}

export interface DoneSession {
  date: ISODate;
  /** Workout id when known (app / gym desk), else the card letter alone (paper sheet). */
  workout?: string;
  card: CardLetter | 'R';
  effort?: number;
  minutes?: number;
  hurt?: boolean;
}

export interface Readiness {
  /** Slept 8 hours or more. */
  sleptWell: boolean;
  /** Muscle soreness 1 (none) – 5 (very sore). */
  soreness: number;
  exams: boolean;
}

export interface PlanInput {
  athlete: PlanAthlete;
  maturity: Maturity;
  sport: Sport;
  today: ISODate;
  /** Sessions logged recently (at least the last 14 days). */
  done: DoneSession[];
  readiness?: Readiness;
  bodyweightOnly: boolean;
  /** Holiday week: no school gym. */
  holiday: boolean;
  form?: FormState;
  weeklyTarget: number;
  weeklyCap: number;
}

export interface Suggestion {
  workout?: Workout;
  /** Sheet code, e.g. "A2". */
  code?: string;
  tier: 1 | 2 | 3;
  level: Level;
  /** Why this one (plain words, shown to the pupil). */
  why: string[];
  /** Easier version because of sleep, exams or soreness. */
  easy: boolean;
  /** Rest is the right call today. */
  rest?: string;
  /** Stop: tell a member of staff / the coach. */
  stop?: string;
  alternatives: Workout[];
  doneThisWeek: number;
  target: number;
}

const yearNum = (yg: string) => Number(/^Y(\d+)$/.exec(yg)?.[1] ?? 13);

/** Training level L1–L4 from the screen (median plate, lowest caps), year group and maturity (report §2). */
export function trainingLevel(a: PlanAthlete, maturity: Maturity): { level: Level; jumpCap: Level } {
  const y = yearNum(a.yearGroup);
  const grades = [a.plates?.ankle, a.plates?.calf, a.plates?.control].filter((g): g is number => g != null);
  let level: Level;
  let jumpCap: Level = 4;
  if (!grades.length) level = y <= 8 ? 1 : 2;
  else {
    const sorted = [...grades].sort((p, q) => p - q);
    const median = sorted[Math.floor(sorted.length / 2)];
    const low = sorted[0];
    level = median <= 1 ? 1 : median <= 3 ? 2 : median === 4 ? 3 : 4;
    if (level === 4 && low < 3) level = 3;
    jumpCap = low <= 2 ? 1 : low === 3 ? 2 : low === 4 ? 3 : 4;
  }
  const cap: Level = maturity === 'pre' ? 2 : maturity === 'circa' ? 3 : 4;
  if (y <= 8) level = Math.min(level, 2) as Level;
  level = Math.min(level, cap) as Level;
  return { level, jumpCap: Math.min(jumpCap, cap) as Level };
}

/** Card tier from level: L1 → Base, L2–L3 → Mid, L4 → Summit (needs a pass). */
export function tierFor(level: Level, summitPass: boolean | undefined): 1 | 2 | 3 {
  return level === 1 ? 1 : level === 4 && summitPass ? 3 : 2;
}

/** Engine tier from the 5 km prediction and age (incline treadmill sessions 1–6). */
export function engineTier(a: PlanAthlete, tier: 1 | 2 | 3): 1 | 2 | 3 {
  const y = yearNum(a.yearGroup);
  const t = a.fiveKSec;
  let e: 1 | 2 | 3 = t == null ? (y <= 8 ? 1 : 2) : t > 27 * 60 ? 1 : t > 21 * 60 ? 2 : 3;
  if (y <= 8) e = 1;
  if (e === 3 && (y < 11 || !a.summitPass)) e = 2;
  return Math.min(e, Math.max(tier, 1) + 1) as 1 | 2 | 3;
}

const strengthCards: CardLetter[] = ['A', 'S', 'X', 'H'];

function eligible(w: Workout, tier: 1 | 2 | 3, input: PlanInput): boolean {
  const y = yearNum(input.athlete.yearGroup);
  if (!w.tiers.includes(tier)) return false;
  if (w.minYear && y < w.minYear) return false;
  if (w.sport && w.sport !== input.sport) return false;
  if (w.needsTreadmill && (input.bodyweightOnly || input.holiday)) return false;
  if (w.maxPerWeek && input.done.filter((d) => d.workout === w.id && daysBetween(d.date, input.today) < 7).length >= w.maxPerWeek) return false;
  return true;
}

/** The least recently done of the candidates (variety without randomness). */
function rotate(cands: Workout[], done: DoneSession[]): Workout | undefined {
  const lastDone = (w: Workout) => done.filter((d) => d.workout === w.id).reduce<string>((a, d) => (d.date > a ? d.date : a), '');
  return [...cands].sort((a, b) => (lastDone(a) < lastDone(b) ? -1 : lastDone(a) > lastDone(b) ? 1 : 0))[0];
}

/** Foster (1998) monotony over the last 7 days of session loads (effort × minutes; rest days count as 0). */
export function monotony(done: DoneSession[], today: ISODate): { load: number; monotony: number; strain: number; sessions: number } {
  const daily = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, -i);
    return done.filter((d) => d.date === day).reduce((a, d) => a + (d.effort ?? 5) * (d.minutes ?? 25), 0);
  });
  const load = daily.reduce((a, b) => a + b, 0);
  const mean = load / 7;
  const sd = Math.sqrt(daily.reduce((a, b) => a + (b - mean) ** 2, 0) / 6);
  const mono = sd > 0 ? mean / sd : load > 0 ? Infinity : 0;
  return { load, monotony: mono, strain: load * (Number.isFinite(mono) ? mono : 0), sessions: done.filter((d) => daysBetween(d.date, today) >= 0 && daysBetween(d.date, today) < 7).length };
}

/** Monday of the week containing `day`. */
function mondayOf(day: ISODate): ISODate {
  const dow = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}

export function suggest(input: PlanInput): Suggestion {
  const { athlete, maturity, today, done } = input;
  const { level } = trainingLevel(athlete, maturity);
  const tier = tierFor(level, athlete.summitPass);
  const monday = mondayOf(today);
  const thisWeek = done.filter((d) => d.date >= monday && d.date <= today);
  const days = new Set(thisWeek.map((d) => d.date)).size;
  const base: Omit<Suggestion, 'why' | 'easy' | 'alternatives'> = { tier, level, doneThisWeek: days, target: input.weeklyTarget };
  const why: string[] = [];

  // Pain first: anything that hurt in the last 7 days.
  const hurt = done.filter((d) => d.hurt && daysBetween(d.date, today) >= 0 && daysBetween(d.date, today) < 7);
  if (hurt.length) {
    why.push('Something hurt this week. Muscle ache is fine; growth-plate pain must stay at 2/10 or less, during and the next morning. Pinpoint bone pain: no running or jumping until the coach says.');
  }
  const loadNow = monotony(done, today);
  if (days >= input.weeklyCap || loadNow.sessions >= 5 || (loadNow.monotony > 2 && loadNow.sessions >= 4)) {
    return { ...base, why: ['Rest is training: your body builds fitness between sessions.'], easy: false, rest: days >= input.weeklyCap ? `You have done ${days} sessions this week, the most that counts. Rest, ski, enjoy it.` : 'Lots of hard days in a row: take a rest or play day.', alternatives: [] };
  }
  if (done.some((d) => d.date === today)) {
    return { ...base, why: ['One session a day is the most that counts. Come back tomorrow (or the day after for legs).'], easy: false, rest: 'Already done today.', alternatives: [] };
  }

  const r = input.readiness;
  const easy = !!r && (!r.sleptWell || r.exams || r.soreness >= 4) || hurt.length > 0;
  if (r && !r.sleptWell) why.push('Short on sleep: the easier version today, no penalty.');
  if (r?.exams) why.push('Exam week: a short session clears the head. The easier version is fine.');
  if (r && r.soreness >= 4) why.push('Sore legs: keep it light today.');

  const yesterdayStrength = done.some((d) => daysBetween(d.date, today) === 1 && strengthCards.includes(d.card as CardLetter));
  const hadE = thisWeek.some((d) => d.card === 'E' || d.card === 'R');
  const hadStrength = thisWeek.some((d) => strengthCards.includes(d.card as CardLetter));

  // Which family: the one missing this week; if both or neither, the one whose qualities have slipped most.
  const avg = (qs: Quality[]) => (input.form ? qs.reduce((a, q) => a + input.form![q], 0) / qs.length : 1);
  const aerobic = avg(['vo2', 'lt', 'speed']);
  const tendon = avg(['achilles', 'strength', 'power']);
  let family: 'E' | 'strength';
  if (input.holiday || input.bodyweightOnly) family = 'strength';
  else if (!hadE && hadStrength) family = 'E';
  else if (hadE && !hadStrength) family = 'strength';
  else family = tendon < aerobic ? 'strength' : 'E';
  if (family === 'strength' && yesterdayStrength && !input.holiday && !input.bodyweightOnly) family = 'E';
  if (maturity === 'pre' && hadE && family === 'E') family = 'strength';

  let cands: Workout[];
  if (family === 'E') {
    const et = engineTier(athlete, tier);
    cands = WORKOUTS.filter((w) => w.card === 'E' && eligible(w, et, input));
    if (easy) cands = cands.filter((w) => w.id === 'E-base' || w.id === 'E-form').concat(WORKOUTS.filter((w) => w.id === 'E-base'));
    why.push(hadStrength ? 'Strength is done this week; now the engine.' : 'Your aerobic engine fades fastest without running: an incline session keeps it.');
  } else {
    const letters: CardLetter[] = input.holiday ? ['H'] : input.bodyweightOnly ? ['X', 'H'] : input.sport !== 'none' ? ['S'] : maturity === 'pre' ? ['A'] : ['A'];
    cands = WORKOUTS.filter((w) => letters.includes(w.card) && eligible(w, tier, input));
    if (maturity === 'pre' && !input.holiday && !input.bodyweightOnly) cands = cands.filter((w) => w.id === 'A-growth' || w.tiers.includes(tier));
    if (easy) cands = WORKOUTS.filter((w) => w.id === (input.holiday ? 'H-home' : 'X-express'));
    if (input.sport === 'ski') why.push('Ski boots switch the Achilles off: the Ski Fix keeps it springy and protects your knees.');
    else if (input.sport === 'snowboard') why.push('The Ski Fix for boarders: even up both legs, and wrists and shoulders ready for falls.');
    else why.push('Strength and Achilles: the qualities that slip quietly while you are not running.');
    if (tendon < 0.9) why.push(`Your tendon and strength Form is at ${Math.round(tendon * 100)}%: this card brings it back.`);
  }
  const workout = rotate(cands, done) ?? WORKOUTS.find((w) => w.id === 'X-express');
  const t = workout && workout.tiers.includes(tier) ? tier : workout ? (workout.tiers.reduce((a, b) => (Math.abs(b - tier) < Math.abs(a - tier) ? b : a)) as 1 | 2 | 3) : tier;
  if (days < input.weeklyTarget) why.push(`${input.weeklyTarget - days} more session${input.weeklyTarget - days === 1 ? '' : 's'} this week keeps your Winter Shield on.`);
  const alternatives = WORKOUTS.filter((w) => w.id !== workout?.id && eligible(w, w.tiers.includes(tier) ? tier : w.tiers[0], input)).slice(0, 6);
  return { ...base, tier: t, workout, code: workout ? `${workout.card}${t}` : undefined, why, easy, alternatives };
}

/** The qualities a done session trains (for Winter Form). Paper-sheet entries carry only the card letter. */
export function sessionQualities(d: Pick<DoneSession, 'workout' | 'card' | 'effort' | 'minutes'>): Quality[] {
  const w = d.workout ? WORKOUTS.find((x) => x.id === d.workout) : undefined;
  if (w) return w.qualities;
  switch (d.card) {
    case 'E':
      return ['vo2', 'lt', 're', 'speed', 'power', 'achilles'];
    case 'A':
      return ['strength', 'achilles', 'patellar', 'power', 're'];
    case 'S':
      return ['strength', 'achilles', 'patellar', 'power'];
    case 'X':
    case 'H':
      return ['strength', 'achilles', 'power'];
    case 'R':
      return (d.minutes ?? 20) >= 20 ? ['vo2', 'lt', 're', 'speed', 'achilles'] : ['re', 'achilles'];
  }
  return QUALITIES;
}
```

## src/engine/winterCoach/form.ts
```ts
// Winter Form: a science-based estimate of how each running quality holds or fades over the White Season, and
// what that means for each card stat. Pure.
//
// Model: the lagged, floor-bounded daily exponential from the research pack ("Detraining, Minimum Effective
// Maintenance, and Retraining in Adolescent Trail Runners", Dec 2026; after Mujika & Padilla 2000, Coyle 1984/85,
// Bosquet 2013, Kubo 2010/2012, Spiering 2021, Zheng 2022, Faigenbaum 1996, Meylan 2014):
//   once a quality has had no effective stimulus for L days,  S(t+1) = Seq + (S(t) − Seq)·exp(−k·m)
// where Seq is the level it settles at under the current regime: the floor with no training, the ski or
// snowboard level with snow sports only, or S_MED with the minimum effective dose (2–3 short, intense sessions
// a week). Below Seq and training, it recovers with the retraining time constant τ. S = 1.00 is the runner's
// autumn level; a treadmill test can re-anchor it (even above 1.00: "faster than the model thought").
//
// This is an estimate with wide uncertainty (the report gives ranges); the app says so, and the spring time
// trial is the real test. It never changes a card rating: it is shown beside it as "Winter Form".
import type { ISODate } from '../../types';
import { addDays, dayNumber, fromDayNumber } from '../dates';

export type Quality = 'vo2' | 'lt' | 're' | 'strength' | 'power' | 'achilles' | 'patellar' | 'speed';
export const QUALITIES: Quality[] = ['vo2', 'lt', 're', 'strength', 'power', 'achilles', 'patellar', 'speed'];

export const QUALITY_LABEL: Record<Quality, string> = {
  vo2: 'Aerobic engine (VO2max)',
  lt: 'Threshold (holding a hard pace)',
  re: 'Running economy',
  strength: 'Leg strength',
  power: 'Springs (reactive power)',
  achilles: 'Achilles stiffness',
  patellar: 'Knee tendon',
  speed: '3–5 km race speed',
};

export interface QualityParams {
  /** Days of lag before decay starts. */
  lag: number;
  /** Equilibrium with no training at all. */
  floor: number;
  /** Decay constant (per day) of the trainable reserve. */
  k: number;
  /** Equilibrium with weekend skiing / snowboarding only. */
  ski: number;
  board: number;
  /** Equilibrium with the minimum effective dose. */
  med: number;
  /** Retraining time constant (days). */
  tau: number;
  /** Effective sessions in 7 days for the minimum effective dose. */
  need: number;
  /** Least effort (0–10) for a session to count, when effort is known. */
  minEffort: number;
}

/**
 * Post-PHV point estimates from the report's implementable model (ranges there). τ for VO2max, strength and the
 * Achilles are the report's (18, 16, 55 d); the others are assumptions from its retraining section (patellar
 * ~6 weeks after unloading, Boesen 2013), marked in DECISIONS.md.
 */
export const PARAMS: Record<Quality, QualityParams> = {
  vo2: { lag: 3, floor: 0.84, k: 0.032, ski: 0.9, board: 0.87, med: 0.985, tau: 18, need: 2, minEffort: 5 },
  lt: { lag: 3, floor: 0.76, k: 0.036, ski: 0.83, board: 0.8, med: 0.97, tau: 18, need: 2, minEffort: 6 },
  re: { lag: 14, floor: 0.88, k: 0.018, ski: 0.9, board: 0.89, med: 0.99, tau: 28, need: 2, minEffort: 0 },
  strength: { lag: 18, floor: 0.82, k: 0.018, ski: 0.9, board: 0.92, med: 1.0, tau: 16, need: 1, minEffort: 0 },
  power: { lag: 7, floor: 0.85, k: 0.026, ski: 0.88, board: 0.89, med: 0.98, tau: 20, need: 1, minEffort: 0 },
  achilles: { lag: 5, floor: 0.7, k: 0.065, ski: 0.72, board: 0.78, med: 0.975, tau: 55, need: 2, minEffort: 0 },
  patellar: { lag: 7, floor: 0.75, k: 0.035, ski: 0.92, board: 0.88, med: 0.98, tau: 42, need: 2, minEffort: 0 },
  speed: { lag: 5, floor: 0.84, k: 0.028, ski: 0.89, board: 0.87, med: 0.985, tau: 21, need: 2, minEffort: 6 },
};

export type Maturity = 'pre' | 'circa' | 'post';
export type Sport = 'ski' | 'snowboard' | 'none';

/** Parameters for one runner: youth (<20) VO2max/LT decay ×1.25; pre-PHV strength/power ×1.5, lag 10 d, floor 0.72, 2×/week. */
export function paramsFor(q: Quality, maturity: Maturity, sport: Sport = 'none'): QualityParams & { m: number } {
  const p = PARAMS[q];
  // With weekend skiing or snowboarding as background activity, one hard session every 7–10 days holds VO2max
  // (Rønnestad 2014); threshold still needs two.
  if (q === 'vo2') return { ...p, need: sport === 'none' ? p.need : 1, m: 1.25 };
  if (q === 'lt') return { ...p, m: 1.25 };
  if ((q === 'strength' || q === 'power') && maturity === 'pre') return { ...p, lag: 10, floor: 0.72, ski: Math.min(p.ski, 0.85), board: Math.min(p.board, 0.85), need: 2, m: 1.5 };
  return { ...p, m: 1 };
}

/**
 * Maturity from year group and sex when nothing better is known: peak height velocity is about 11.5–12 in girls
 * and 13.5–14 in boys (report: Mirwald offsets ±1 yr). Girls Y7 pre, Y8 circa, Y9+ post; boys Y7–8 pre, Y9–10
 * circa, Y11+ post. Staff: post.
 */
export function maturityOf(yearGroup: string, sex: 'M' | 'F'): Maturity {
  const y = Number(/^Y(\d+)$/.exec(yearGroup)?.[1] ?? 99);
  if (sex === 'F') return y <= 7 ? 'pre' : y === 8 ? 'circa' : 'post';
  return y <= 8 ? 'pre' : y <= 10 ? 'circa' : 'post';
}

/** One session as a stimulus: which qualities it trains, and how hard it felt (0–10) if known. */
export interface Stimulus {
  date: ISODate;
  qualities: Quality[];
  effort?: number;
}

/** A measurement that resets a quality (e.g. a treadmill time trial faster than expected). */
export interface Anchor {
  date: ISODate;
  qualities: Quality[];
  value: number;
}

export type FormState = Record<Quality, number>;

export const fullForm = (): FormState => Object.fromEntries(QUALITIES.map((q) => [q, 1])) as FormState;

/** Whether a session counts for a quality (intensity matters for the aerobic qualities: Hickson 1985). */
export function counts(s: Stimulus, q: Quality, p: QualityParams): boolean {
  return s.qualities.includes(q) && (s.effort == null || s.effort >= p.minEffort);
}

export interface FormDay {
  date: ISODate;
  state: FormState;
}

export interface SimInput {
  start: ISODate;
  end: ISODate;
  stimuli: Stimulus[];
  anchors?: Anchor[];
  sport: Sport;
  maturity: Maturity;
  initial?: FormState;
}

/** Simulate day by day from `start` (state = initial, default 1.00) to `end` inclusive. */
export function simulateForm(input: SimInput): FormDay[] {
  const { sport, maturity } = input;
  let state: FormState = { ...(input.initial ?? fullForm()) };
  const days: FormDay[] = [];
  const s0 = dayNumber(input.start);
  const s1 = dayNumber(input.end);
  const byDay = new Map<number, Stimulus[]>();
  for (const s of input.stimuli) byDay.set(dayNumber(s.date), [...(byDay.get(dayNumber(s.date)) ?? []), s]);
  const anchorsBy = new Map<number, Anchor[]>();
  for (const a of input.anchors ?? []) anchorsBy.set(dayNumber(a.date), [...(anchorsBy.get(dayNumber(a.date)) ?? []), a]);
  // The runner was training until the season started, so the lag counts from the day before it.
  const last: Partial<Record<Quality, number>> = Object.fromEntries(QUALITIES.map((q) => [q, s0 - 1]));
  // Stimuli before the start still count towards "last stimulus" and the trailing week.
  for (const s of input.stimuli) {
    const d = dayNumber(s.date);
    if (d >= s0) continue;
    for (const q of QUALITIES) if (counts(s, q, paramsFor(q, maturity, sport)) && d > last[q]!) last[q] = d;
  }
  for (let d = s0; d <= s1; d++) {
    const next = { ...state };
    for (const q of QUALITIES) {
      const p = paramsFor(q, maturity, sport);
      let n = 0;
      for (let x = d - 6; x <= d; x++) for (const s of byDay.get(x) ?? []) if (counts(s, q, p)) n++;
      // The lag runs from the last day the minimum effective dose was met: one session a week does not hold a
      // quality that needs two (pre-PHV strength: Faigenbaum 2009).
      if (n >= p.need) last[q] = d;
      const base = sport === 'ski' ? p.ski : sport === 'snowboard' ? p.board : p.floor;
      const eq = n >= p.need ? p.med : n > 0 ? (base + p.med) / 2 : base;
      const since = last[q] == null ? Infinity : d - last[q]!;
      const s = state[q];
      if (s < eq && n > 0) next[q] = s + (eq - s) * (1 - Math.exp(-1 / p.tau));
      else if (s > eq && since > p.lag) next[q] = eq + (s - eq) * Math.exp(-p.k * p.m);
      for (const a of anchorsBy.get(d) ?? []) if (a.qualities.includes(q)) next[q] = a.value;
    }
    state = next;
    days.push({ date: fromDayNumber(d), state });
  }
  return days;
}

/** Card stat → the qualities behind it. */
export const STAT_QUALITIES: Record<string, Quality[]> = {
  RACE: ['speed', 're'],
  SPD: ['speed', 're', 'power'],
  END: ['vo2', 'lt'],
  CLB: ['vo2', 'strength', 'achilles'],
  DSC: ['patellar', 'strength'],
  NAV: ['speed'],
  ARM: ['achilles', 'strength', 'power'],
};

export function statFactor(state: FormState, stat: string): number {
  const qs = STAT_QUALITIES[stat] ?? ['speed'];
  return qs.reduce((a, q) => a + state[q], 0) / qs.length;
}

/**
 * The Winter Form value of a stat: the card rating scaled by the fitness kept. Ratings are age-graded speed
 * (a run 5% slower scores ~5% lower), so a quality at 95% of its autumn level shows as ~95% of the rating.
 */
export function formStat(rating: number, state: FormState, stat: string): number {
  return Math.max(40, Math.min(99, Math.round(rating * statFactor(state, stat))));
}

/** The weekly routine the forecast assumes when a runner "keeps it up": the plan's two sessions a week. */
export function routine(from: ISODate, days: number, week: Stimulus[][]): Stimulus[] {
  const out: Stimulus[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i + 1);
    const slot = week[i % 7] ?? [];
    for (const s of slot) out.push({ ...s, date: day });
  }
  return out;
}

/** Spring tendon trap: strength far ahead of the Achilles (report: alert when the gap exceeds 0.15). */
export function tendonGap(state: FormState): number {
  return state.strength - state.achilles;
}
```

## src/ui/pupil/train/TrainPage.tsx
```ts
// Train (Winter Coach): the pupil's own winter coach. Today's card picked for them (their level, their sport,
// what they did this week, which quality is slipping most), how their Winter Form is holding, logging a session
// or a run, and the coach's questions. Design rules from the research pack: flexible weekly target with rest
// built in, loss shown honestly but never shamed, informational feedback, choice, no public ranking, no
// reminders at night. See DECISIONS.md, "Winter Coach".
import './train.css';
import { useEffect, useMemo, useState } from 'react';
import { useData } from '../../data/DataContext';
import { useAccount } from '../../cloud/account';
import { useToast } from '../../components/Toast';
import { Panel } from '../../components/common';
import { useLocal, useMyCard } from '../local';
import { buzz, chime } from '../juice';
import { displayName } from '../../../engine/display';
import { addDays, daysBetween, formatShortDate } from '../../../engine/dates';
import { formToday, isHolidayWeek, type StatForm } from '../../../engine/winterCoach/athlete';
import { maturityOf, QUALITIES, QUALITY_LABEL, type Sport } from '../../../engine/winterCoach/form';
import { suggest, trainingLevel, type DoneSession, type Readiness } from '../../../engine/winterCoach/plan';
import { WORKOUTS, type Workout } from '../../../engine/winterCoach/library';
import { checkTrainLog, trainLogPerformance, type NewTrainLog, type TrainLog } from '../../../engine/winterCoach/logs';
import { WorkoutView } from './WorkoutView';

const STAT_NAME: Record<string, string> = { END: 'Endurance', SPD: 'Speed', CLB: 'Climbing', DSC: 'Descending', ARM: 'Armour' };

const TUTORIAL = [
  { title: 'Your Winter Form', text: 'Each stat on your card has a Winter Form: how much of it you are keeping while you ski. Without training it fades, some things fast (your Achilles in weeks), some slowly (strength).' },
  { title: 'Two sessions a week keep it', text: 'Twenty to thirty minutes, twice a week, on different days. The app picks today’s card for you from your level, your sport and what you did this week. You can always choose another.' },
  { title: 'Do it, then log it', text: 'Follow the card, then tap Done: how hard it felt and whether anything hurt. No phone in the gym? Tell the member of staff on duty which card you did.' },
  { title: 'Safe and honest', text: 'Ask a member of staff for a demonstration. Stop if anything hurts sharply. Rest days are part of training: the most that counts is three sessions a week.' },
];

function Tutorial({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const step = TUTORIAL[i];
  return (
    <div className="tt-overlay" role="dialog" aria-modal="true" aria-label="How Train works">
      <div className="tt-card">
        <div className="tt-dots">
          {TUTORIAL.map((_, j) => (
            <span key={j} className={j === i ? 'on' : ''} />
          ))}
        </div>
        <h2>{step.title}</h2>
        <p>{step.text}</p>
        <div className="row-between">
          <button className="btn" onClick={onDone}>
            Skip
          </button>
          <button className="btn btn-primary" onClick={() => (i < TUTORIAL.length - 1 ? setI(i + 1) : onDone())} data-testid="tutorial-next">
            {i < TUTORIAL.length - 1 ? 'Next' : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** One stat's Winter Form: frosted when it has slipped below the card rating. */
function StatRow({ s }: { s: StatForm }) {
  const slipped = s.now < s.rating;
  const kept = Math.max(0, Math.min(100, Math.round((100 * (s.now - 40)) / Math.max(1, s.rating - 40))));
  return (
    <div className={`tf-row${slipped ? ' frosty' : ''}`}>
      <div className="tf-name">
        {STAT_NAME[s.stat]} <span className="muted tiny">{s.stat}</span>
      </div>
      <div className="tf-bar" aria-hidden="true">
        <div style={{ width: `${kept}%` }} />
      </div>
      <div className="tf-num">
        <strong>{s.now}</strong>
        <span className="muted tiny"> / {s.rating}</span>
      </div>
      <div className="tf-fore small">
        Keep it up: <strong>{s.keep}</strong> in 2 weeks · stop: {s.skip}
      </div>
    </div>
  );
}

export function TrainPage() {
  const { derived, config, today, commit } = useData();
  const account = useAccount();
  const toast = useToast();
  const [me, setMe] = useMyCard();
  const [tutorialSeen, setTutorialSeen] = useLocal('tasuki.train.tutorial');
  const [prefsRaw, setPrefsRaw] = useLocal(`tasuki.train.prefs.${me}`);
  const [readyRaw, setReadyRaw] = useLocal(`tasuki.train.ready.${me}.${today}`);
  const [seenRaw, setSeenRaw] = useLocal(`tasuki.train.seen.${me}`);
  const [pending, setPending] = useState<TrainLog[]>([]);
  const [doing, setDoing] = useState<{ workout: Workout; tier: 1 | 2 | 3 } | null>(null);
  const [logging, setLogging] = useState<{ workout?: Workout; tier?: 1 | 2 | 3; run?: boolean } | null>(null);
  const [moment, setMoment] = useState<{ kind: 'up' | 'down'; text: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const d = me ? derived.athletes.get(me) : undefined;
  const prefs = useMemo(() => {
    try {
      return { sport: undefined as Sport | undefined, bodyweight: false, ...(prefsRaw ? JSON.parse(prefsRaw) : {}) };
    } catch {
      return { sport: undefined as Sport | undefined, bodyweight: false };
    }
  }, [prefsRaw]);
  const readiness: Readiness | undefined = useMemo(() => {
    try {
      return readyRaw ? (JSON.parse(readyRaw) as Readiness) : undefined;
    } catch {
      return undefined;
    }
  }, [readyRaw]);
  const send = account?.viewer && !account.preview ? account.train : undefined;

  useEffect(() => {
    if (send) send.mine().then(setPending, () => setPending([]));
  }, [send]);

  const cards = useMemo(() => [...derived.athletes.values()].filter((x) => x.athlete.active && x.form).sort((a, b) => displayName(a.athlete).localeCompare(displayName(b.athlete))), [derived]);

  const pendingDone: DoneSession[] = pending.map((p) => ({ date: p.date, workout: p.workout, card: p.card, effort: p.effort, minutes: p.minutes, hurt: p.hurt }));
  const view = useMemo(() => (d?.form ? formToday(d.form, pendingDone, today, config.winter.season.end) : undefined), [d, pendingDone, today, config]); // eslint-disable-line react-hooks/exhaustive-deps

  // Woohoo or gentle frost: compare with what this phone showed last time (only this runner ever sees it).
  useEffect(() => {
    if (!view || !me) return;
    const now = Object.fromEntries(view.stats.map((s) => [s.stat, s.now]));
    let before: Record<string, number> = {};
    try {
      before = seenRaw ? JSON.parse(seenRaw) : {};
    } catch {
      before = {};
    }
    const ups = view.stats.filter((s) => before[s.stat] != null && s.now > before[s.stat]);
    const downs = view.stats.filter((s) => before[s.stat] != null && s.now < before[s.stat]);
    if (ups.length) {
      setMoment({ kind: 'up', text: ups.map((s) => `${STAT_NAME[s.stat]} ${before[s.stat]} → ${s.now}`).join(' · ') });
      chime('big');
      buzz([30, 40, 60]);
    } else if (downs.length) {
      setMoment({ kind: 'down', text: downs.map((s) => `${STAT_NAME[s.stat]} cooled ${before[s.stat]} → ${s.now}`).join(' · ') });
    }
    if (JSON.stringify(now) !== JSON.stringify(before)) setSeenRaw(JSON.stringify(now));
  }, [view, me]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me || !d || picking) {
    return (
      <Panel title="Train: which card is yours?">
        <p className="small muted">Pick your card once; this phone remembers it.</p>
        <div className="tc-pick">
          {cards.map((x) => (
            <button
              key={x.athlete.id}
              className="btn"
              onClick={() => {
                setMe(x.athlete.id);
                setPicking(false);
              }}
            >
              {displayName(x.athlete)}
            </button>
          ))}
        </div>
        {!cards.length && <p className="muted">Winter Coach starts with the White Season ({formatShortDate(config.winter.season.start)}).</p>}
      </Panel>
    );
  }
  if (!d.form || !view) {
    return (
      <Panel title="Train">
        <p>Winter Coach starts with the White Season on {formatShortDate(config.winter.season.start)}, for everyone on the winter roster.</p>
      </Panel>
    );
  }

  const a = d.athlete;
  const sport: Sport = prefs.sport ?? a.winterSport ?? d.form.sport;
  const maturity = d.form.maturity ?? maturityOf(a.yearGroup, a.sex);
  const plates = { ankle: d.ratings.arm.ankle, calf: d.ratings.arm.calf, control: d.ratings.arm.control };
  const planAthlete = { yearGroup: a.yearGroup, sex: a.sex, summitPass: !!a.summitPass, plates, fiveKSec: d.prediction?.predictedSec };
  const holiday = isHolidayWeek(today, config);
  const done = [...d.form.done, ...pendingDone.filter((p) => p.date > d.form!.asOf)];
  const sug = suggest({ athlete: planAthlete, maturity, sport, today, done, readiness, bodyweightOnly: prefs.bodyweight, holiday, form: view.state, weeklyTarget: config.winter.minDaysPerWeek, weeklyCap: config.winter.weeklyCap });
  const { level } = trainingLevel(planAthlete, maturity);
  const savePrefs = (p: Partial<typeof prefs>) => setPrefsRaw(JSON.stringify({ ...prefs, ...p }));
  const weekDays = sug.doneThisWeek;
  const steps = [!!readiness, weekDays >= 1, weekDays >= 2];
  const slipping = view.stats.filter((s) => s.now < s.rating);
  const lowest = QUALITIES.reduce((lo, q) => (view.state[q] < view.state[lo] ? q : lo), QUALITIES[0]);

  if (doing) {
    return (
      <WorkoutView
        workout={doing.workout}
        code={`${doing.workout.card}${doing.tier}`}
        level={doing.tier === 3 ? 4 : doing.tier === 1 ? 1 : (Math.min(3, Math.max(2, level)) as 2 | 3)}
        bodyweight={prefs.bodyweight || holiday}
        easy={sug.easy}
        onClose={() => setDoing(null)}
        onDone={() => {
          setLogging({ workout: doing.workout, tier: doing.tier });
          setDoing(null);
        }}
      />
    );
  }

  const submit = async (log: NewTrainLog) => {
    const problems = checkTrainLog(log, today);
    if (problems.length) return toast(problems.join(' '), 'err');
    const gain = view.withOne.filter((s) => s.keep > s.skip);
    try {
      if (send) {
        await send.submit([log]);
        setPending(await send.mine());
      } else if (!account?.viewer) {
        const p = trainLogPerformance({ ...log, id: `coach-${Date.now()}`, uid: 'coach' }, config, new Date().toISOString());
        await commit({ put: { performances: [{ ...p, source: 'coach', gym: { ...p.gym!, loggedBy: 'coach' } }] } });
      } else {
        toast('Preview: nothing is sent.', 'ok');
      }
      setLogging(null);
      chime('moment');
      buzz([20, 30, 40]);
      setMoment({ kind: 'up', text: gain.length ? `Logged! This session saves ${gain.map((s) => `${s.stat} +${s.keep - s.skip}`).join(', ')} over the next week.` : 'Logged! Your Winter Form is holding.' });
      if (log.hurt) toast('Thanks for saying. Rest it, and the coach will check in. Sharp or pinpoint bone pain: no running or jumping until you have spoken to the coach.', 'ok');
    } catch (e) {
      toast(`Not sent: ${e instanceof Error ? e.message : String(e)}`, 'err');
    }
  };

  return (
    <div className="stack train">
      {!tutorialSeen && <Tutorial onDone={() => setTutorialSeen('1')} />}
      {moment && (
        <div className={`tm-moment tm-${moment.kind}`} role="status" onClick={() => setMoment(null)}>
          <div className="tm-icon" aria-hidden="true">
            {moment.kind === 'up' ? '🔥' : '❄️'}
          </div>
          <div>
            <strong>{moment.kind === 'up' ? 'Woohoo!' : 'A bit of frost'}</strong>
            <div>{moment.text}</div>
            {moment.kind === 'down' && <div className="small">One session this week thaws it. Your card rating is safe; this is your Winter Form.</div>}
          </div>
        </div>
      )}

      <div className="tr-head">
        <div>
          <h1 className="tr-hello">Hi {a.preferredName || displayName(a)}</h1>
          <div className="small muted">
            {holiday ? 'Holiday week: home cards and runs count.' : 'Two sessions on different days this week keep your Winter Shield on.'}{' '}
            <button className="linkish" onClick={() => setTutorialSeen(null)}>
              How it works
            </button>{' '}
            ·{' '}
            <button className="linkish" onClick={() => setPicking(true)}>
              Not you?
            </button>
          </div>
        </div>
        <div className="tr-week" aria-label={`This week: ${weekDays} of ${sug.target} sessions`}>
          {steps.map((on, i) => (
            <span key={i} className={on ? 'on' : ''} title={i === 0 ? 'Check-in' : `Session ${i}`}>
              {i === 0 ? '✓' : i}
            </span>
          ))}
        </div>
      </div>

      {!readiness && sug.rest == null && (
        <Panel title="Quick check-in (3 taps)">
          <ReadinessForm onSave={(r) => setReadyRaw(JSON.stringify(r))} />
        </Panel>
      )}

      <Panel title={sug.rest ? 'Today: rest' : `Today's card: ${sug.code ?? ''}`}>
        {sug.rest ? (
          <p>
            {sug.rest} <span className="muted">{sug.why.join(' ')}</span>
          </p>
        ) : sug.workout ? (
          <>
            <h2 className="tr-card">
              <span className="tw-code">{sug.code}</span> {sug.workout.title} <span className="muted small">· {sug.workout.minutes} min</span>
            </h2>
            <ul className="small">
              {sug.why.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
            <div className="row">
              <button className="btn btn-accent btn-lg" onClick={() => setDoing({ workout: sug.workout!, tier: sug.tier })} data-testid="start-workout">
                Start
              </button>
              <button className="btn" onClick={() => setLogging({ workout: sug.workout, tier: sug.tier })}>
                Already done it: log it
              </button>
            </div>
          </>
        ) : null}
        <details className="tr-more">
          <summary>Choose a different card</summary>
          <div className="tc-pick">
            {[...sug.alternatives, ...WORKOUTS.filter((w) => w.card === 'H' && !sug.alternatives.includes(w))].map((w) => (
              <button key={w.id} className="btn" onClick={() => setDoing({ workout: w, tier: w.tiers.includes(sug.tier) ? sug.tier : w.tiers[0] })}>
                <strong>{w.card}</strong> {w.title}
              </button>
            ))}
          </div>
        </details>
        <div className="row small" style={{ marginTop: 8 }}>
          <label>
            On the snow I…{' '}
            <select className="select" style={{ width: 'auto' }} value={sport} onChange={(e) => savePrefs({ sport: e.target.value as Sport })}>
              <option value="ski">ski</option>
              <option value="snowboard">snowboard</option>
              <option value="none">neither</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.bodyweight} onChange={(e) => savePrefs({ bodyweight: e.target.checked })} /> No equipment (bodyweight only)
          </label>
          <button className="btn btn-sm" onClick={() => setLogging({ run: true })}>
            Log a run outside
          </button>
        </div>
      </Panel>

      {logging && (
        <Panel title={logging.run ? 'Log a run outside' : `Log: ${logging.workout?.card ?? ''}${logging.tier ?? ''} ${logging.workout?.title ?? ''}`}>
          <LogForm
            today={today}
            minutes={logging.workout?.minutes ?? 25}
            run={!!logging.run}
            onCancel={() => setLogging(null)}
            onSend={(f) =>
              submit({
                athleteId: a.id,
                date: f.date,
                kind: logging.run ? 'run' : 'gym',
                card: logging.run ? 'R' : logging.workout!.card,
                ...(logging.run ? {} : { workout: logging.workout!.id, tier: logging.tier }),
                minutes: f.minutes,
                effort: f.effort,
                hurt: f.hurt,
                ...(f.km ? { km: f.km } : {}),
                ...(prefs.bodyweight || holiday ? { bodyweight: true } : {}),
                sport,
                by: 'pupil',
              })
            }
          />
        </Panel>
      )}

      <Panel title="Your Winter Form">
        <p className="small muted" style={{ marginTop: 0 }}>
          An estimate from sports-science research on how fitness fades and holds (it is not a test). Your card ratings do not change: this shows what you are keeping. The spring time trial is the real test.
        </p>
        {view.stats.map((s) => (
          <StatRow key={s.stat} s={s} />
        ))}
        {slipping.length > 0 && (
          <p className="small">
            Slipping most: <strong>{QUALITY_LABEL[lowest]}</strong> ({Math.round(view.state[lowest] * 100)}% of your autumn level).{' '}
            {['achilles', 'strength', 'power', 'patellar'].includes(lowest) ? 'An Armour or Ski Fix card brings it back.' : 'An Engine card brings it back.'}
          </p>
        )}
        {d.form.tendonAlert && <p className="small tw-caution">Your legs are strong from skiing but your Achilles has had no running load: do your calf raises and pogos so spring running does not hurt.</p>}
        {d.form.anchoredOn && (d.form.anchorGain ?? 0) > 0 && (
          <p className="small">🚀 Your treadmill test on {formatShortDate(d.form.anchoredOn)} was faster than the model expected: speed reset to {Math.round((1 + d.form.anchorGain!) * 100)}%.</p>
        )}
        <details className="small">
          <summary>If you stopped now, by the spring</summary>
          <p>{view.stats.map((s) => `${STAT_NAME[s.stat]} ${s.rating} → about ${s.spring}`).join(' · ')}. Two short sessions a week keep almost all of it (research: 94–100%).</p>
        </details>
      </Panel>

      {pending.length > 0 && (
        <Panel title="Waiting for the coach">
          {pending.map((p) => (
            <PendingRow key={p.id} log={p} onReply={async (text) => {
              await send?.reply(p.id, text);
              setPending(await send!.mine());
            }} />
          ))}
        </Panel>
      )}
    </div>
  );
}

function ReadinessForm({ onSave }: { onSave: (r: Readiness) => void }) {
  const [sleptWell, setSlept] = useState<boolean | null>(null);
  const [soreness, setSore] = useState<number | null>(null);
  const [exams, setExams] = useState(false);
  return (
    <div className="tr-ready">
      <div>
        Slept 8 hours or more?{' '}
        <button className={`btn btn-sm ${sleptWell === true ? 'btn-primary' : ''}`} onClick={() => setSlept(true)}>Yes</button>{' '}
        <button className={`btn btn-sm ${sleptWell === false ? 'btn-primary' : ''}`} onClick={() => setSlept(false)}>No</button>
      </div>
      <div>
        Legs:{' '}
        {['😀 fresh', '🙂', '😐', '😣', '😖 very sore'].map((l, i) => (
          <button key={l} className={`btn btn-sm ${soreness === i + 1 ? 'btn-primary' : ''}`} onClick={() => setSore(i + 1)}>
            {l}
          </button>
        ))}
      </div>
      <label className="check">
        <input type="checkbox" checked={exams} onChange={(e) => setExams(e.target.checked)} /> Exam week
      </label>
      <button className="btn btn-primary" disabled={sleptWell == null || soreness == null} onClick={() => onSave({ sleptWell: !!sleptWell, soreness: soreness ?? 1, exams })}>
        Done
      </button>
    </div>
  );
}

function LogForm({ today, minutes, run, onSend, onCancel }: { today: string; minutes: number; run: boolean; onSend: (f: { date: string; minutes: number; effort: number; hurt: boolean; km?: number }) => void; onCancel: () => void }) {
  const [date, setDate] = useState(today);
  const [mins, setMins] = useState(String(minutes));
  const [effort, setEffort] = useState<number | null>(null);
  const [hurt, setHurt] = useState<boolean | null>(null);
  const [km, setKm] = useState('');
  const faces = ['0 rest', '1–2 very easy', '3–4 easy', '5–6 somewhat hard', '7–8 hard', '9–10 flat out'];
  const values = [0, 2, 4, 6, 8, 10];
  return (
    <div className="tr-log">
      <div className="row">
        <label className="small">
          Date <input className="input" type="date" value={date} max={today} min={addDays(today, -14)} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="small">
          Minutes <input className="input" type="number" min={1} max={240} value={mins} onChange={(e) => setMins(e.target.value)} style={{ width: 90 }} />
        </label>
        {run && (
          <label className="small">
            km (optional) <input className="input" type="number" step="0.1" min={0} value={km} onChange={(e) => setKm(e.target.value)} style={{ width: 90 }} />
          </label>
        )}
      </div>
      <div className="small">How hard did the whole session feel?</div>
      <div className="tc-pick">
        {faces.map((f, i) => (
          <button key={f} className={`btn btn-sm ${effort === values[i] ? 'btn-primary' : ''}`} onClick={() => setEffort(values[i])}>
            {f}
          </button>
        ))}
      </div>
      <div className="small">Did anything hurt?</div>
      <div className="row">
        <button className={`btn btn-sm ${hurt === false ? 'btn-primary' : ''}`} onClick={() => setHurt(false)}>No</button>
        <button className={`btn btn-sm ${hurt === true ? 'btn-primary' : ''}`} onClick={() => setHurt(true)}>Yes</button>
      </div>
      {hurt && <p className="small tw-caution">Rest it and tell a parent or the member of staff. The coach will check in. Pinpoint bone pain, or pain below the kneecap or at the back of the heel above 2/10: no running or jumping until you have spoken to the coach.</p>}
      <div className="row">
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn btn-accent" disabled={effort == null || hurt == null || !(Number(mins) > 0)} onClick={() => onSend({ date, minutes: Math.round(Number(mins)), effort: effort!, hurt: !!hurt, ...(Number(km) > 0 ? { km: Number(km) } : {}) })} data-testid="send-log">
          Send
        </button>
      </div>
    </div>
  );
}

function PendingRow({ log, onReply }: { log: TrainLog; onReply: (text: string) => Promise<void> }) {
  const [text, setText] = useState(log.reply ?? '');
  const w = log.workout ? WORKOUTS.find((x) => x.id === log.workout) : undefined;
  return (
    <div className="tr-pending">
      <div>
        {formatShortDate(log.date)} · {log.card === 'R' ? 'Run outside' : `${log.card}${log.tier ?? ''} ${w?.title ?? ''}`} · {log.minutes} min{' '}
        <span className="muted tiny">({daysBetween(log.date, log.at?.slice(0, 10) ?? log.date) >= 0 ? 'waiting' : ''})</span>
      </div>
      {log.query && (
        <div className="small">
          <strong>Coach asks:</strong> {log.query}
          <div className="row">
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer" maxLength={300} />
            <button className="btn btn-sm" disabled={!text.trim()} onClick={() => onReply(text.trim())}>
              Reply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
```

## src/ui/pupil/train/WorkoutView.tsx
```ts
// One workout, step by step: safety first, the warm-up, each block with the runner's own sets, reps and effort,
// the coaching cues, a link to a vetted demonstration, and the wind-down.
import { useState } from 'react';
import { EFFORT, SAFETY, WARM_UP, WIND_DOWN, exercise, itemText, type Level, type Workout } from '../../../engine/winterCoach/library';

function DemoLink({ url, publisher, adFree }: { url: string; publisher: string; adFree: boolean }) {
  return (
    <a className="tw-demo" href={url} target="_blank" rel="noopener noreferrer">
      ▶ Watch: {publisher}
      {!adFree && <span className="tiny muted"> (YouTube player: adverts are possible)</span>}
    </a>
  );
}

export function WorkoutView({ workout, code, level, bodyweight, easy, onDone, onClose }: { workout: Workout; code: string; level: Level; bodyweight: boolean; easy: boolean; onDone: () => void; onClose: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const steps = workout.blocks.length + 2;
  return (
    <div className="tw" data-testid="workout-view">
      <div className="row-between">
        <h2 className="tw-title">
          <span className="tw-code">{code}</span> {workout.title}
        </h2>
        <button className="btn btn-sm" onClick={onClose}>
          Back
        </button>
      </div>
      <p className="small">{workout.goal}</p>
      {easy && <p className="tw-easy">Easier version today: one round less in every block, and stop each set with an extra rep or two in the tank.</p>}
      <details className="tw-safety" open>
        <summary>Safety: read before you start</summary>
        <ul>
          {SAFETY.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </details>
      <p className="small">
        <strong>Effort today:</strong> {EFFORT[level]}. Choose a weight that lets you finish every rep with good form.
      </p>

      <section className={`tw-block${ticked.has(0) ? ' done' : ''}`}>
        <h3>
          <label className="check">
            <input type="checkbox" checked={ticked.has(0)} onChange={() => setTicked((t) => new Set(t.has(0) ? [...t].filter((x) => x !== 0) : [...t, 0]))} /> {WARM_UP.title}
          </label>
        </h3>
        <ul className="small">
          {WARM_UP.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <DemoLink {...WARM_UP.video} />
      </section>

      {workout.blocks.map((b, i) => {
        const items = bodyweight ? (b.bodyweight ?? b.gym) : b.gym;
        const n = i + 1;
        return (
          <section key={b.title} className={`tw-block${ticked.has(n) ? ' done' : ''}`}>
            <h3>
              <label className="check">
                <input type="checkbox" checked={ticked.has(n)} onChange={() => setTicked((t) => new Set(t.has(n) ? [...t].filter((x) => x !== n) : [...t, n]))} /> {b.title}
                {b.minutes && !/min/.test(b.title) ? <span className="muted tiny"> · {b.minutes} min</span> : null}
              </label>
            </h3>
            {b.note && <p className="small tw-note">{b.note}</p>}
            {items.map((it) => {
              const e = exercise(it.ex);
              const t = itemText(it, level, bodyweight);
              const key = `${b.title}-${it.ex}`;
              return (
                <div key={key} className="tw-ex">
                  <button className="tw-ex-head" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}>
                    <strong>{t.name}</strong>
                    <span className="tw-rx">{t.rx}</span>
                  </button>
                  {open === key && (
                    <div className="tw-ex-body small">
                      {!bodyweight && e.bodyweight !== 'Same' && <div className="muted">Kit: {e.kit}. No kit: {e.bodyweight}.</div>}
                      <ul>
                        {e.cues.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                      {e.faults && <div className="muted">Watch for: {e.faults.join(' ')}</div>}
                      {e.caution && <div className="tw-caution">{e.caution}</div>}
                      {e.video && <DemoLink {...e.video} />}
                      {e.guide && <DemoLink {...e.guide} />}
                      <div className="tiny muted">For a demonstration, please ask a member of staff.</div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}

      <section className={`tw-block${ticked.has(steps - 1) ? ' done' : ''}`}>
        <h3>
          <label className="check">
            <input type="checkbox" checked={ticked.has(steps - 1)} onChange={() => setTicked((t) => new Set(t.has(steps - 1) ? [...t].filter((x) => x !== steps - 1) : [...t, steps - 1]))} /> {WIND_DOWN.title}
          </label>
        </h3>
        <ul className="small">
          {WIND_DOWN.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </section>
      <div className="tw-progress" aria-label={`${ticked.size} of ${steps} parts done`}>
        <div style={{ width: `${(100 * ticked.size) / steps}%` }} />
      </div>
      <button className="btn btn-accent btn-lg tw-finish" onClick={onDone} data-testid="workout-done">
        Done: log it
      </button>
      <p className="tiny muted">Source: {workout.source}, from the squad's research pack (youth strength and incline treadmill evidence). Information only, not medical advice.</p>
    </div>
  );
}
```

## src/engine/spirits.ts
```ts
// 獣道 Kemonomichi ("animal trail": the paths animals wear through the mountains, the first trails
// anyone ever ran). Each of the six stats has a spirit animal from Japan's wild places, the RACE rating has
// the troop, and two more stand for rest and for coming back. Pure data and words: nothing here changes a
// rating. The pictures are in src/ui/art/Spirits.tsx.
import type { RatingKey, StatKey } from './types';
import { STAT_KEYS } from './types';

export type SpiritId = 'falcon' | 'eagle' | 'serow' | 'pika' | 'owl' | 'panda' | 'monkey' | 'dugong' | 'rabbit';

export interface Spirit {
  id: SpiritId;
  name: string;
  /** Japanese name, for flavour. */
  jp: string;
  /** The rating it stands for; rest and comeback stand for no rating. */
  stat?: RatingKey;
  /** One word for what it brings to a runner. */
  gift: string;
  /** Where it lives. */
  home: string;
  /** Short, true facts (checked against field guides and the Ministry of the Environment). */
  facts: string[];
  /** Why it is this stat's spirit, in one line for a pupil. */
  why: string;
}

export const SPIRITS: Record<SpiritId, Spirit> = {
  falcon: {
    id: 'falcon',
    name: 'Peregrine falcon',
    jp: 'ハヤブサ',
    stat: 'SPD',
    gift: 'Speed',
    home: 'Sea cliffs and mountain crags all over Japan',
    facts: [
      'The fastest animal on Earth: in a hunting dive it has been timed at well over 300 km/h.',
      'The Hayabusa bullet train that runs north through Iwate is named after it.',
      'It folds its wings back into a teardrop to cut through the air.',
    ],
    why: 'SPD is how fast you can go when it counts. Short, sharp, relaxed: like a falcon folding its wings.',
  },
  eagle: {
    id: 'eagle',
    name: "Steller's sea eagle",
    jp: 'オオワシ',
    stat: 'END',
    gift: 'Endurance',
    home: 'The coasts of the Sea of Okhotsk; winters in Hokkaido',
    facts: [
      'One of the heaviest eagles in the world: a big female can weigh about 9 kg.',
      'Every winter many fly from Kamchatka and the Okhotsk coast to Hokkaido, and back again in spring.',
      'Its huge orange beak is the largest of any eagle.',
    ],
    why: 'END is going the distance. The great eagle crosses a sea every winter, one steady wingbeat at a time.',
  },
  serow: {
    id: 'serow',
    name: 'Japanese serow',
    jp: 'カモシカ',
    stat: 'CLB',
    gift: 'Climbing',
    home: 'Steep forest and crags in the mountains of Honshu, including Iwate',
    facts: [
      'A goat-antelope found only in Japan, and a Special Natural Monument.',
      'Lives on slopes so steep that people need their hands, and walks up them calmly.',
      'You might meet one on the trails around Appi: stand still and it often stares right back.',
    ],
    why: 'CLB is going uphill well. The serow climbs like it has all day: short steps, steady breath, never in a panic.',
  },
  pika: {
    id: 'pika',
    name: 'Pika',
    jp: 'ナキウサギ',
    stat: 'DSC',
    gift: 'Descent',
    home: 'Boulder fields high in the mountains of Hokkaido',
    facts: [
      'A cousin of rabbits, about the size of your fist, left behind in the mountains since the Ice Age.',
      'Darts across loose boulders and scree with quick, light steps.',
      'Does not hibernate: all summer it gathers grass into hay piles to eat in winter.',
    ],
    why: 'DSC is coming down fast and safely. Quick light feet, eyes ahead, never stuck on one rock: pure pika.',
  },
  owl: {
    id: 'owl',
    name: "Blakiston's fish owl",
    jp: 'シマフクロウ',
    stat: 'NAV',
    gift: 'Navigation',
    home: 'Old forest rivers in eastern Hokkaido',
    facts: [
      'One of the largest owls in the world, and one of the rarest birds in Japan.',
      'Hunts fish in dark rivers at night, finding its way by sight and sound.',
      'The Ainu people call it Kotan kor kamuy: the god who watches over the village.',
    ],
    why: 'NAV is knowing where you are. The fish owl reads the river in the dark; you read the map and the land.',
  },
  panda: {
    id: 'panda',
    name: 'Red panda',
    jp: 'レッサーパンダ',
    stat: 'ARM',
    gift: 'Armour',
    home: 'Mountain bamboo forests of the Himalaya; a favourite in Japanese zoos',
    facts: [
      'Its ankles turn so far that it can climb down a tree head first.',
      'Fur on the soles of its feet grips snow and ice and keeps them warm.',
      'Balances on thin branches high above the ground, all day long.',
    ],
    why: 'ARM is your ankles, calves and balance: the armour that keeps you upright on roots, rocks and snow. Nobody has better ankles than a red panda.',
  },
  monkey: {
    id: 'monkey',
    name: 'Snow monkey',
    jp: 'ニホンザル',
    stat: 'RACE',
    gift: 'Racing',
    home: 'Snowy mountain forests of Tohoku and Nagano',
    facts: [
      'Lives further north than any other monkey in the world (people apart).',
      'Gets through winters of deep snow, and some troops warm up in hot springs.',
      'Lives in troops that look after each other: nobody faces the winter alone.',
    ],
    why: 'RACE is what you do on the big days, with your team. Like a troop, an ekiden squad gets through it together.',
  },
  dugong: {
    id: 'dugong',
    name: 'Dugong',
    jp: 'ジュゴン',
    gift: 'Rest',
    home: 'Warm seagrass meadows; Japan is the northern edge of its world, around Okinawa',
    facts: [
      'A gentle grazer of seagrass, and a distant cousin of the elephant.',
      'Moves slowly, rests often, and has done fine like that for millions of years.',
      'It surfaces to breathe every few minutes, then sinks back down to graze.',
    ],
    why: 'Rest is part of training. Holiday weeks and rest weeks are dugong weeks: your trail waits for you.',
  },
  rabbit: {
    id: 'rabbit',
    name: 'Amami rabbit',
    jp: 'アマミノクロウサギ',
    gift: 'Comeback',
    home: 'Two small islands only: Amami-Ōshima and Tokunoshima',
    facts: [
      'An ancient kind of rabbit with short ears, found nowhere else on Earth.',
      'Mongooses brought to Amami nearly wiped it out. After 30 years of work the island was declared free of them in 2024, and the rabbits came back.',
      'A Special Natural Monument of Japan.',
    ],
    why: 'Missed a week? Everyone does. The Amami rabbit nearly vanished and came back. So can your trail: one run starts it again.',
  },
};

/** Stat names in words (as on the card's 'Why?' sheets). */
export const STAT_LONG: Record<RatingKey, string> = { SPD: 'Speed', END: 'Endurance', CLB: 'Climb', DSC: 'Descent', NAV: 'Navigation', ARM: 'Armour', RACE: 'Race' };

export const STAT_SPIRIT: Record<RatingKey, SpiritId> = {
  SPD: 'falcon',
  END: 'eagle',
  CLB: 'serow',
  DSC: 'pika',
  NAV: 'owl',
  ARM: 'panda',
  RACE: 'monkey',
};

/** The six stat spirits in card order. */
export const STAT_SPIRITS: SpiritId[] = STAT_KEYS.map((k) => STAT_SPIRIT[k]);

/** The spirits a runner can walk with: one per stat, plus the troop. */
export const COMPANIONS: SpiritId[] = [...STAT_SPIRITS, 'monkey'];

export function isSpiritId(s: unknown): s is SpiritId {
  return typeof s === 'string' && s in SPIRITS;
}

/**
 * A runner's default companion: the spirit of their strongest unlocked stat (ties go to card order), or the
 * serow, the trail guide of the Appi mountains, for a runner with nothing unlocked yet.
 */
export function defaultCompanion(stats: Partial<Record<StatKey, { locked: boolean; value?: number }>>): SpiritId {
  let best: StatKey | undefined;
  for (const k of STAT_KEYS) {
    const s = stats[k];
    if (!s || s.locked || s.value == null) continue;
    if (best == null || s.value > (stats[best]!.value ?? 0)) best = k;
  }
  return best ? STAT_SPIRIT[best] : 'serow';
}

/** A stable pick from a list for a given day (so a line does not change on every render, but does day to day). */
export function pickForDay<T>(items: readonly T[], dayKey: string, salt = 0): T {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < dayKey.length; i++) h = Math.imul(h ^ dayKey.charCodeAt(i), 16777619);
  return items[Math.abs(h) % items.length];
}

/** Trail lore: where running comes from. Short, sourced, and shown one at a time on the Trail page. */
export const LORE: { title: string; text: string }[] = [
  { title: 'Born to run', text: 'Humans are built for distance: springy Achilles tendons, big bottom muscles that steady each stride, and sweat to stay cool. Some scientists think our ancestors ran animals down over hours in the heat (Bramble & Lieberman, Nature, 2004).' },
  { title: 'The first trails', text: 'Long before roads, people followed kemonomichi (獣道): the paths animals wear through forests and over passes. Every trail you run started as one.' },
  { title: 'The first ekiden', text: 'In April 1917 relay teams ran from Kyoto to Tokyo along the old Tōkaidō road, about 500 km over three days, passing a sash from runner to runner. The tasuki on your card is that sash.' },
  { title: 'Runners of the canyons', text: "The Rarámuri people of Mexico's Copper Canyon are famous for running huge distances over rough mountain trails, often in simple sandals, and for races where teams kick a wooden ball for many kilometres." },
  { title: 'The mountain monks', text: 'On Mount Hiei near Kyoto, a few monks of the Tendai school take on the kaihōgyō: walking and running mountain paths for 1,000 days over seven years.' },
  { title: 'Small steps uphill', text: 'Animals that live on steep slopes, like the serow, do not leap up them: they take short, steady steps. Trail runners do the same, and walk the steepest bits with hands on knees.' },
  { title: 'Eyes ahead', text: 'Going downhill, good runners look 3–4 metres ahead, not at their feet. Your brain plans the next few steps while your feet do the current one.' },
  { title: 'Rest makes you fitter', text: 'Training breaks your body down a little; rest is when it builds back stronger. That is why the trail never punishes a holiday week.' },
];
```
