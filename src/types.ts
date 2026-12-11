// Tasuki Cards data model (spec section 2). Raw inputs only: every rating is derived by src/engine.
// Names are never keys. Every record created by "Load demo data" carries demo: true.

export type Sex = 'M' | 'F';
export type YearGroup = 'Y7' | 'Y8' | 'Y9' | 'Y10' | 'Y11' | 'Y12' | 'Y13' | 'Staff';
export const YEAR_GROUPS: YearGroup[] = ['Y7', 'Y8', 'Y9', 'Y10', 'Y11', 'Y12', 'Y13', 'Staff'];
export type DisplayMode = 'full' | 'first_initial' | 'alias';

/** ISO date 'YYYY-MM-DD' (a calendar date in Asia/Tokyo). */
export type ISODate = string;
/** ISO timestamp, e.g. new Date().toISOString(). */
export type ISOTimestamp = string;
/** ISO week id 'YYYY-Www', weeks Monday–Sunday. */
export type ISOWeek = string;

export type Accessory = 'cap' | 'headband' | 'glasses' | 'none';
export const ACCESSORIES: Accessory[] = ['cap', 'headband', 'glasses', 'none'];

export interface Avatar {
  seed: number;
  /** 0..5 */
  skinTone: number;
  /** 0..7 */
  hairStyle: number;
  /** 0..5 */
  hairColour: number;
  /** key into the kit palette (src/ui/avatar/palette.ts), e.g. 'academy-navy' */
  kitColour: string;
  accessory: Accessory;
  /** The Silly Lab: optional extras by slot (hat, face, mouth, held, buddy, feet, back, trail), by item key. */
  extras?: Partial<Record<'hat' | 'face' | 'mouth' | 'held' | 'buddy' | 'feet' | 'back' | 'trail', string>>;
}

export interface Athlete {
  id: string;
  givenName: string;
  familyName: string;
  preferredName: string;
  /** Any script (romaji, kanji, katakana), any order, nicknames, typos learned from imports. */
  aliases: string[];
  sex: Sex;
  yearGroup: YearGroup;
  /**
   * Start year of the academic year the yearGroup refers to (2026 = Sept 2026–Aug 2027).
   * Used to estimate age for results from earlier years. Absent: the academic year of the as-of date.
   */
  yearGroupYear?: number;
  /** ISO date. Coach-only: never displayed on cards, boards or print exports. */
  dob?: ISODate;
  displayMode: DisplayMode;
  publicAlias?: string;
  /** Excluded from absolute boards; still appears on In-Form, Streak and Surge boards. */
  absoluteBoardOptOut: boolean;
  /**
   * false: a whole-school runner (e.g. from the Green Long Ducker), kept for matching and the field, not shown
   * as a squad member until they have raced in two different events. Absent or true: squad.
   */
  squad?: boolean;
  /** Family opted out of the website's pupil view: shown there only as "Hidden runner", with no card. */
  hiddenOnline?: boolean;
  /**
   * Coach-only: school sign-ins that have sent this runner's treadmill logs and been approved, so a log from
   * a different account for this card is flagged. Never published.
   */
  schoolAccounts?: string[];
  /** Coach-only: the runner's school email, for the squad email list (Roster → Email list). Never published. */
  email?: string;
  house?: string;
  /** Coach-only: standing height in cm (to check ARM levels for a size bias). Never on cards, boards or the pupil copy. */
  heightCm?: number;
  /** The date heightCm was measured. */
  heightMeasuredOn?: ISODate;
  avatar: Avatar;
  active: boolean;
  /**
   * In the White Season gym programme (Dec–Apr). Absent: true for an active Y7–Y13 pupil, false for Staff
   * (see inWinterProgramme in src/engine/white.ts).
   */
  winterProgramme?: boolean;
  /** Holds a Summit pass (may log tier 3, the Summit level). Date the pass was given. */
  summitPass?: { date: ISODate };
  /** What they do on the snow this winter (Winter Coach picks the Ski Fix card from it). Absent: ski. */
  winterSport?: 'ski' | 'snowboard' | 'none';
  /**
   * Logs from the app: 'trusted' (default) go straight in; 'check' wait for the coach, who can ask for evidence.
   * Coach-only.
   */
  trust?: 'trusted' | 'check';
  notes?: string;
  demo?: boolean;
  createdAt?: ISOTimestamp;
}

export type CourseKind = 'circuit' | 'climb' | 'descent' | 'nav' | 'race_course' | 'other';
export type BenchmarkMode = 'age_grade' | 'fixed';

export interface Course {
  id: string;
  name: string;
  kind: CourseKind;
  distanceKm: number;
  climbM: number;
  /** Default 1.00 */
  terrainFactor: number;
  benchmarkMode: BenchmarkMode;
  /** Fixed mode: 99-point open (18–30) standard in seconds. */
  t99OpenM?: number;
  t99OpenF?: number;
  version: number;
  notes?: string;
  demo?: boolean;
}

export type EventKind = 'race' | 'relay' | 'parkrun' | 'time_trial' | 'session' | 'test';

export interface CategoryWinner {
  category: string;
  /** Winning time for reference (outsiders are never stored as athletes, and their names are not kept). */
  timeSec: number;
}

/** Spec "Event". Named TasukiEvent to avoid clashing with the DOM Event type. */
export interface TasukiEvent {
  id: string;
  name: string;
  date: ISODate;
  kind: EventKind;
  courseId?: string;
  distanceKm?: number;
  climbM?: number;
  official: boolean;
  notes?: string;
  /** Total finishers including outsiders (non-roster competitors). */
  fieldSize?: number;
  categoryWinners?: CategoryWinner[];
  demo?: boolean;
}

export type PerfKind =
  | 'race'
  | 'relay_leg'
  | 'parkrun'
  | 'long_run'
  | 'circuit'
  | 'climb'
  | 'descent'
  | 'bleep'
  | 'nav'
  | 'arm'
  /** A session on a school treadmill, logged by the pupil from a photo of the console. Habit, not ratings. */
  | 'treadmill'
  /** White Season gym session (a laminated workout card). Never feeds any rating: streaks, board and badges only. */
  | 'gym_session';
/** Kinds a coach can enter as a result (gym sessions come from the Gym Log sheet or the holiday Form). */
export const PERF_KINDS: PerfKind[] = ['race', 'relay_leg', 'parkrun', 'long_run', 'circuit', 'climb', 'descent', 'bleep', 'nav', 'arm', 'treadmill'];

export type PerfSource = 'coach' | 'paste' | 'voice' | 'form' | 'sheet' | 'app';

/** One White Season gym session: the card code, its tier (none for a tierless card), and the "!" flag. */
export interface GymSession {
  card: string;
  tier?: 1 | 2 | 3;
  /** "!" on the sheet or "Yes" on the Form: something hurt. Coach-only. */
  hurt: boolean;
  /** The session falls in a holiday week. */
  holiday: boolean;
  /** Winter Coach workout id (e.g. 'A-engine') when logged in the app or at the gym desk. */
  workout?: string;
  minutes?: number;
  /** Done with no equipment. */
  bodyweight?: boolean;
  /** Run outside (card R): distance if known. */
  km?: number;
  /** Run outside: metres climbed, when a watch file gave it. */
  climbM?: number;
  /** Read from a watch or phone file (GPX, TCX, FIT): only the summary is kept. */
  file?: 'gpx' | 'tcx' | 'fit';
  /** Who logged it: the pupil in the app, a member of staff at the gym desk, or the coach. */
  loggedBy?: 'pupil' | 'staff' | 'coach';
}

/** One leg's ARM results (Season 0 onwards). */
/** One leg (also exported as ArmSide, its name in the 18 Nov 2026 build). */
export interface ArmLeg {
  /** The Lunge: knee-to-wall, cm from the wall to the big toe. */
  ankleCm?: number;
  /** The Wall: single-leg heel raises at 60 bpm (reps; the engine caps them at config.arm.calfRepCap). */
  calfReps?: number;
  /** The Throne: the lowest seat passed with 3 clean one-leg squat taps, 0–5 (0 = cannot pass T1 yet). */
  throne?: number;
  /** Full pistol squat, 3 clean reps: the "No Throne" mastery badge. Never feeds ARM. */
  pistol?: boolean;
  /** Eyes-closed stork, seconds. Before Season 0 only; kept, but no longer feeds ARM. */
  storkSec?: number;
  /** Hop and freeze: distance landed and held on the same leg (cm). Recorded, not scored (except an interim CONTROL level). */
  hopCm?: number;
  /** Hop & Freeze furthest line frozen (cm), as stored by the 18 Nov 2026 build; read like hopCm. */
  hopLineCm?: number;
}
export type ArmSide = ArmLeg;

/**
 * ARM test results. Per leg (`left`, `right`) from Season 0; the engine takes the weaker side. A single value
 * (the fields at the top level) is the weaker side, as in every record made before November 2026.
 */
export interface ArmMeasures {
  /** Knee-to-wall, cm (weaker side) */
  ankleCm?: number;
  /** Single-leg heel raises, full range, steady tempo, capped count (weaker side) */
  calfReps?: number;
  /** Throne level passed, 0–5 (weaker leg) */
  throne?: number;
  /** Eyes-closed single-leg stance, seconds (weaker side). The balance plate before Season 0. */
  storkSec?: number;
  /** Hop distance (cm, weaker leg). */
  hopCm?: number;
  /** Before Season 0: hop-and-stick passed on both legs (lifted balance L4 to L5). */
  hopStickBothLegs?: boolean;
  left?: ArmLeg;
  right?: ArmLeg;
  /** The protocol the test followed, e.g. 'ARM-S0-v2' (stamped when saved). */
  protocol?: string;
  /** Throne seat heights (cm) for T1–T5 in force on the day, so a later change of kit cannot reinterpret it. */
  throneSeatsCm?: number[];
}

/** One sustained climb found in a GPX recording. */
export interface GpxClimb {
  /** Where it starts, km from the start. */
  startKm: number;
  /** Horizontal distance of the climb (km). */
  horizKm: number;
  gainM: number;
  /** Time on the climb (s), when the file has times. */
  sec?: number;
  /** Average grade (%). */
  gradePct: number;
}

/**
 * What a GPX file said about a run: numbers only. The track (positions, start point), heart rate and any
 * other extension data are never kept.
 */
export interface GpxSummary {
  /** The track's name in the file, if any (trimmed to 80 characters). */
  name?: string;
  /** Points used (after dropping points less than 3 m apart). */
  points: number;
  /** Horizontal distance (km). */
  distanceKm: number;
  /** Climb and descent (m), from smoothed elevation. */
  climbM: number;
  descentM: number;
  minEleM?: number;
  maxEleM?: number;
  /** First to last point (s). */
  elapsedSec?: number;
  /** Elapsed time less the stops (s). */
  movingSec?: number;
  /** Tokyo date of the first timed point. */
  date?: ISODate;
  /** Sustained climbs (at most 40, in order). */
  climbs: GpxClimb[];
  /** All the sustained climbs together: horizontal km, metres gained and time on them. */
  climbing?: { horizKm: number; gainM: number; sec?: number };
  /** Things to check before saving (see GPX_FLAG_TEXT in src/engine/gpx.ts). */
  flags: string[];
}

export interface HistoryEntry {
  at: ISOTimestamp;
  by: string;
  before: Partial<Performance> | null;
  after: Partial<Performance> | null;
  reason: string;
}

export interface Performance {
  id: string;
  athleteId: string;
  eventId?: string;
  /** Course the result was run on. Resolution order: performance.courseId, then the event's courseId. */
  courseId?: string;
  date: ISODate;
  kind: PerfKind;
  distanceKm?: number;
  climbM?: number;
  /** Overrides the course terrainFactor when set. */
  terrainFactor?: number;
  timeSec?: number;
  place?: number;
  fieldSize?: number;
  category?: string;
  // relay
  legNumber?: number;
  teamName?: string;
  racedEarlierSameDay?: boolean;
  // bleep
  bleepLaps?: number;
  // nav
  navErrors?: number;
  navVariant?: string;
  routeKmEff?: number;
  // arm
  arm?: ArmMeasures;
  // descent
  cleanRun?: boolean;
  // treadmill (climbM is worked out from the incline: distance × incline)
  inclinePct?: number;
  /** How hard it felt, 1 (very easy) to 10 (flat out): the pupil's own word, never a heart rate. */
  effort?: number;
  // gym_session
  gym?: GymSession;
  /**
   * From a GPX file: the summary numbers (never the track). The result's own distance, climb and time stay the
   * official ones; the climbs here let CLB be scored from the climbing alone.
   */
  gpx?: GpxSummary;
  /** Coach entry defaults true; student-reported defaults false until the coach ticks it. */
  verified: boolean;
  source: PerfSource;
  /** The exact text the result came from (raw input is kept as entered). */
  rawInput: string;
  /** Corrections are never destructive. */
  history: HistoryEntry[];
  /** Soft delete: a deleted performance is kept (with history) but ignored by every calculation. */
  deleted?: boolean;
  createdAt?: ISOTimestamp;
  demo?: boolean;
}

/** Circuit performances count as participation automatically (derived, not stored). */
export type ParticipationType = 'circuit' | 'saturday_run' | 'freeze' | 'top_up';

/** What a winter top-up session was. 'run' is outdoors; 'gym' is a coached gym session (e.g. Tuesday mornings). */
export type TopUpActivity = 'run' | 'treadmill' | 'gym' | 'armour' | 'ski';

export type SoreSpot = 'heel' | 'achilles' | 'calf' | 'shin' | 'knee' | 'hip' | 'foot' | 'other';

/**
 * A winter top-up session (Winter Mode). Logged by the pupil through a school form or by the coach.
 * It never feeds a rating, a PB or a prediction: treadmills are not calibrated and the entry is self-reported.
 */
export interface TopUp {
  activity: TopUpActivity;
  minutes: number;
  km?: number;
  /** Surges or strides at spring race pace were done in this session. */
  sharp?: boolean;
  /** 'photo': a photo of the treadmill or watch screen came with the form; 'coach': the coach saw it. */
  proof?: 'photo' | 'coach' | 'link' | 'none';
  /** Soreness or pain afterwards, 0–10. */
  soreness?: number;
  /** Where it is sore. Heel and knee matter most in growing pupils (Sever's, Osgood-Schlatter). */
  soreWhere?: SoreSpot;
  note?: string;
}

export interface Participation {
  id: string;
  athleteId: string;
  isoWeek: ISOWeek;
  type: ParticipationType;
  date: ISODate;
  /** Set when type is 'top_up'. */
  topUp?: TopUp;
  /**
   * Set on a 'freeze': who applied it. 'self_rf' is a pupil's recovery week (allowance per half-term), 'medical'
   * is applied by the coach with no limit. Absent on freezes made before White Season: read as 'coach'.
   * A freeze never stores a reason, anywhere.
   */
  freezeKind?: 'coach' | 'self_rf' | 'medical';
  demo?: boolean;
}

/** A stretch of the winter: school holidays (no school runs) or the snow season (skiing, gym). */
export interface WinterPhase {
  id: string;
  name: string;
  start: ISODate;
  end: ISODate;
  kind: 'holiday' | 'snow';
}

export interface HalfTerm {
  id: string;
  name: string;
  start: ISODate;
  end: ISODate;
}

export interface Calendar {
  /** Holiday weeks neither count toward nor break a streak. */
  holidayWeeks: ISOWeek[];
  /** One streak freeze allowed per half-term. */
  halfTerms: HalfTerm[];
  /** Winter Mode: the weeks in which top-up sessions keep the streak alive. Empty or absent: off. */
  winter?: WinterPhase[];
}

export interface ManualAchievement {
  id: string;
  athleteId: string;
  type: 'expedition' | 'custom';
  name: string;
  date: ISODate;
  /** An emoji or short icon key. */
  icon: string;
  demo?: boolean;
}

export interface AppMeta {
  lastBackupAt?: ISOTimestamp;
  demoLoaded?: boolean;
  /** Who is recorded in correction history. */
  coachName?: string;
  /**
   * "Our school" names (Harrow, ハロウ, 安比, Appi): a pasted result whose club column contains one of these
   * is offered as a new athlete instead of being treated as an outsider.
   */
  ourSchoolNames?: string[];
  /** Holiday Form CSV: column mapping (field → header text), remembered between imports. */
  gymFormMapping?: Record<string, string>;
  /** Holiday Form rows that could not be matched to a runner (shown on the coach radar until dismissed). */
  gymUnmatched?: { key: string; name: string; email?: string; date?: ISODate; card?: string; at: ISOTimestamp }[];
  /** The week of the last weekly post copied (for the template rotation). */
  lastPostWeek?: ISOWeek;
}

/** Everything the app stores. Export/import uses exactly this shape. */
export interface DataSnapshot {
  schemaVersion: number;
  athletes: Athlete[];
  courses: Course[];
  events: TasukiEvent[];
  performances: Performance[];
  participation: Participation[];
  achievements: ManualAchievement[];
  /** Every config version ever applied; the current config is the highest version. */
  configs: import('./engine/config').Config[];
  calendar: Calendar;
  meta: AppMeta;
}

export const SCHEMA_VERSION = 1;
