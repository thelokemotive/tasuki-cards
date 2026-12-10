// Every scoring constant lives here, in one versioned object (spec section 0 and 8).
// Settings edits create a new version; every derived rating records the version it used.
import type { Sex, YearGroup } from '../types';
import { DEFAULT_PREDICT as DEFAULT_PREDICT_VALUES } from './predict';
import { GPX_DEFAULTS } from './gpx';

/** Percentile points for the bleep (20 m shuttle run) table columns. */
export const BLEEP_PERCENTILES = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95] as const;

export type AgeGradeTableId = 'alan_jones_2025' | 'fallback_provisional';

/** One laminated workout card (White Season). */
export interface WinterCard {
  code: string;
  name: string;
  /** No tier digit (e.g. "Run outside"). */
  tierless?: boolean;
}

export interface RouteStation {
  name: string;
  /** Cumulative km from the start. */
  km: number;
  /** The last station of Day 1. */
  dayFinish?: boolean;
}

export interface WhiteHalfTerm {
  id: string;
  name: string;
  start: string;
  end: string;
}

/** The White Season calendar (weeks Monday–Sunday, Asia/Tokyo). */
export interface WhiteSeason {
  name: string;
  /** First Monday and last Sunday of the season. */
  start: string;
  end: string;
  /** Mondays of the counted term weeks. */
  termWeeks: string[];
  /** Mondays of the neutral holiday weeks. */
  holidayWeeks: string[];
  /** Half-terms for the self-RF allowance. */
  halfTerms: WhiteHalfTerm[];
}

export const WHITE_DEFAULTS = {
  whiteEnabled: true,
  season: {
    name: 'White Season 2026–27',
    start: '2026-12-07',
    end: '2027-04-11',
    termWeeks: ['2026-12-07', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29'],
    holidayWeeks: ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-02-15', '2027-02-22', '2027-04-05'],
    halfTerms: [
      { id: 'autumn-2026', name: 'Autumn (to Fri 11 Dec)', start: '2026-11-02', end: '2026-12-11' },
      { id: 'spring1-2027', name: 'Spring 1', start: '2027-01-11', end: '2027-02-12' },
      { id: 'spring2-2027', name: 'Spring 2', start: '2027-03-01', end: '2027-04-07' },
    ],
  } as WhiteSeason,
  cards: [
    { code: 'E', name: 'Engine' },
    { code: 'A', name: 'Armour' },
    { code: 'S', name: 'Ski Fix' },
    { code: 'X', name: 'Express' },
    { code: 'H', name: 'Holiday Express' },
    { code: 'R', name: 'Run outside (20 min+)', tierless: true },
  ] as WinterCard[],
  tierNames: ['Base', 'Mid', 'Summit'],
  slogan: 'Keep the tasuki moving',
  weeklyCap: 3,
  minDaysPerWeek: 2,
  selfRfPerHalfTerm: 2,
  missGraceWeeks: 1,
  kmPerSession: null as number | null,
  route: [
    { name: 'Ōtemachi', km: 0 },
    { name: 'Tsurumi', km: 21.3 },
    { name: 'Totsuka', km: 44.4 },
    { name: 'Hiratsuka', km: 65.8 },
    { name: 'Odawara', km: 86.7 },
    { name: 'Ashinoko', km: 107.5, dayFinish: true },
    { name: 'Odawara', km: 128.3 },
    { name: 'Hiratsuka', km: 149.6 },
    { name: 'Totsuka', km: 171.0 },
    { name: 'Tsurumi', km: 194.1 },
    { name: 'Ōtemachi', km: 217.1 },
  ] as RouteStation[],
  radarSessionsFlag: 4,
  radarQuietWeeks: 2,
  holidayHeroSessions: 4,
  postTemplates: [
    'Winter Ekiden: {cardsWeek} cards this week moved our tasuki {kmWeek} km. We are on leg {leg}, {kmToNext} km from {nextStation}. Keep the tasuki moving!',
    '{kmWeek} km this week from {cardsWeek} cards. Next stop: {nextStation}, {kmToNext} km away. Two cards a week keeps the tasuki moving.',
    'Leg {leg} of the Hakone route. {cardsWeek} cards logged, {kmWeek} km added. {nextStation} is {kmToNext} km ahead. Comeback Thaws: {thawNames}.',
    'The tasuki has travelled {kmTotal} km. This week: {cardsWeek} cards, {kmWeek} km. Next station {nextStation} in {kmToNext} km.',
    'Gym cards done: {cardsWeek} this week. That is {kmWeek} km on the road to {nextStation} ({kmToNext} km to go). Write your code in today’s box!',
    '{thawCount} Comeback Thaws this week ({thawNames}). Team total {kmTotal} km, leg {leg}, {kmToNext} km to {nextStation}. Keep the tasuki moving.',
  ],
  postTotalTemplates: [
    'Winter Ekiden: the tasuki has now travelled {kmTotal} km along the Hakone route. Next station {nextStation}, {kmToNext} km away. Keep the tasuki moving!',
    '{kmTotal} km and counting. Leg {leg}, {kmToNext} km to {nextStation}. Two cards a week keeps the tasuki moving.',
  ],
  postMaxWords: 60,
};

export interface Config {
  version: number;
  createdAt: string;
  /** Free-text note shown in the config history ("Raised anchor to 0.82"). */
  note?: string;
  /** Set on a version the app created by itself (a one-off migration), so it is never applied twice. */
  migration?: string;

  ageGrade: {
    /** Which standard table to use. 'fallback_provisional' marks every age-graded rating provisional. */
    table: AgeGradeTableId;
    /**
     * Standards below 1 mile (the road tables' shortest distance). 'world_record_curve': the runner's mile
     * standard scaled along the track world records (200 m to the mile), so short efforts are judged against
     * what is really possible over that distance. 'extrapolate': the mile–5 km slope carried downwards (the
     * rule before November 2026; 10–13% too generous at 550 m).
     */
    subMile: 'world_record_curve' | 'extrapolate';
    /** Fallback (provisional) table, spec 3.4. */
    fallback: {
      open5kSec: Record<Sex, number>;
      /** Distance scaling exponent from 5 km for D <= 5 km. */
      expShort: number;
      /** Distance scaling exponent from 5 km for D > 5 km. */
      expLong: number;
      /** Age factor (multiplies speed): Std = OpenStd / AF. Keys are ages; 18–30 = 1.000. Linear between keys. */
      ageFactors: Record<Sex, Record<number, number>>;
    };
  };

  age: {
    /** Age on 1 September of the academic year, by year group. */
    yearGroupAgeOnSept1: Record<Exclude<YearGroup, 'Staff'>, number>;
    /** Added for an assumed mid-year birthday. */
    midYearOffset: number;
    /** Staff without a date of birth. */
    staffDefaultAge: number;
    /** Month (1–12) and day the academic year starts. */
    academicYearStartMonth: number;
    academicYearStartDay: number;
    /** Reference age for the open standard in fixed-benchmark mode (spec 3.6: Std(25, sex, 5)). */
    fixedReferenceAge: number;
    /** Reference distance (km) for the fixed-benchmark age adjustment (spec 3.6: Std(age, sex, 5)). */
    fixedReferenceKm: number;
  };

  runScore: {
    /** 80% age grade ("national class") = 99. */
    anchorAG: number;
    min: number;
    max: number;
  };

  freshness: {
    decayGraceMonths: number;
    decayPointsPerMonth: number;
    expireMonths: number;
  };

  growthShield: {
    enabled: boolean;
    /** Displayed stat = max(current, peak12m − margin). */
    margin: number;
    windowMonths: number;
  };

  race: {
    /** Weights for the top 3 / 2 / 1 race FreshScores. */
    weights3: [number, number, number];
    weights2: [number, number];
  };

  spd: {
    /** Short races also feed SPD (go-live plan 1): SPD = best of the Circuit and short races. */
    allowRaces: boolean;
    /** A verified race, relay leg or parkrun with D_eff at or below this (km) feeds SPD. */
    raceMaxKmEff: number;
  };

  clb: {
    /** Hill races also feed CLB (go-live plan 1). The climb course still counts. */
    allowRaces: boolean;
    /** A verified race, relay leg, parkrun or long run needs at least this much climb (m)… */
    raceMinClimbM: number;
    /** …and at least this much climb per km of distance (m/km) to feed CLB. */
    raceMinClimbPerKm: number;
    /**
     * Big mountain races are rarely 50 m/km (a 50 km race with 2,000 m is 40 m/km). A run with at least
     * minClimbM of climb and minPerKm per km also feeds CLB. Off in config versions from before Dec 2026.
     */
    bigClimb: { enabled: boolean; minClimbM: number; minPerKm: number };
    /**
     * The bigger the climb, the bigger the credit: CLB age grade × exp(kappa × ln(climb ÷ pivotM)²) above pivotM,
     * at most maxCredit. withDurability: a whole race (or a climb inside one) also gets END's durability credit
     * for its total effort, so a long hill race is not marked down for being long. Off in versions before Dec 2026.
     */
    vertical: { enabled: boolean; pivotM: number; kappa: number; maxCredit: number; withDurability: boolean };
    /**
     * A run from a GPX file with sustained climbs (at least minGainM in total) is scored for CLB on the climbs
     * alone: their time against the standard for their effort, horizontal km + metres climbed × kmPer100m ÷ 100
     * (Scarf 2007: 1 m of climb ≈ 8 m of flat for fell runners; a climb on its own has no descent to pay for).
     */
    split: { enabled: boolean; kmPer100m: number; minGainM: number };
  };

  end: {
    allowLongRuns: boolean;
    /** Minimum D_eff (km) for a race/parkrun/long run to set END. */
    longRunMinKmEff: number;
    /** Bleep table (laps at each percentile in BLEEP_PERCENTILES), by sex and age 11–18 (18 = 18+). PROVISIONAL. */
    bleepTable: Record<Sex, Record<number, number[]>>;
    bleepMinAge: number;
    bleepMaxAge: number;
    /** Rating = clamp(round(base + slope × P), base, capAtP95) up to P95. */
    bleepBase: number;
    bleepSlope: number;
    bleepCapAtP95: number;
    /** Above P95: linear from capAtP95 at L_P95 to topScore at topMultiplier × L_P95. */
    bleepTopMultiplier: number;
    bleepTopScore: number;
    bleepProvisional: boolean;
    /**
     * Durability credit for long efforts (Dec 2026); see src/engine/endurance.ts. The standards follow the best
     * runners in the world, who slow very little as races get longer; a typical club runner slows at about Riegel
     * typicalExponent (1.15, Vickers & Vertosick 2016). Above pivotKm, END's age grade is multiplied by
     * (D ÷ pivotKm)^typicalExponent ÷ (Std(D) ÷ Std(pivotKm)) (never below 1) × exp(kappa × ln(D ÷ pivotKm)²),
     * at most maxCredit: a typical runner keeps their level as races get longer, plus a bonus that grows the
     * further they go. Off in config versions from before Dec 2026 (END was the plain age grade).
     */
    durability: { enabled: boolean; pivotKm: number; typicalExponent: number; kappa: number; maxCredit: number };
  };

  nav: {
    allowance: number;
    penaltySecPerError: number;
    /** navErrors >= this → NAV 40. */
    maxErrors: number;
    /** Fallback reference pace: best verified race pace with D_eff <= this (km). */
    refRaceMaxKmEff: number;
    /** Efficiency that scores the minimum (spec 3.9: NAV = 40 + 59 × (eff − 0.5) / 0.5). */
    effAtMin: number;
    /**
     * Riegel exponent for predicting a nav route time from a race of another distance (go-live plan 6):
     * T_route = T_race × (route ÷ race D_eff)^riegelExponent. Used only with no Circuit and no short race.
     */
    riegelExponent: number;
    provisional: boolean;
  };

  arm: {
    /** Minimum value for levels 1..5 (weaker side). */
    ankleCm: [number, number, number, number, number];
    calfReps: [number, number, number, number, number];
    /**
     * The third plate. 'control' (Season 0, Nov 2026): THE THRONE, a one-leg squat to a rigid seat; the level is
     * the lowest seat passed on the weaker leg (0–5). 'balance' (before): eyes-closed stork seconds (storkSec),
     * with level 5 = level 4 and hop-and-stick passed on both legs. Older config versions read as 'balance'.
     */
    plate3: 'control' | 'balance';
    /** Levels 1..4 (seconds) for the 'balance' plate. Level 5 = level-4 threshold and hop-and-stick on both legs. */
    storkSec: [number, number, number, number];
    /** 'balance' plate only: Hop & Freeze passes when the line frozen is at least this (cm) on both legs (18 Nov 2026 build). */
    hopGateCm: number;
    /** Heel raises are counted up to this many (the Wall stops there); more is counted as the cap. */
    calfRepCap: number;
    /** Throne seat heights (cm) for T1..T5. Stamped on every test so a change of kit is visible. */
    throneSeatsCm: [number, number, number, number, number];
    /** Protocol id stamped on new ARM records. */
    protocol: string;
    /**
     * Interim CONTROL level for a test with no Throne result (the Lower Sixth, tested on 19 Nov 2026 before the
     * Throne existed). Only the hop counts, never the stork: hopping past hopCm and holding the landing on BOTH
     * legs gives `level`, set no higher than where most pupils are expected to start (T2), so it cannot beat a
     * real Throne result. It counts only while the test is under `months` old, and any Throne result in the
     * ARM window replaces it, up or down. A rating that uses it is marked provisional.
     */
    interim: {
      enabled: boolean;
      level: number;
      hopCm: number;
      /**
       * The hop ladder: each further distance (cm) the weaker leg reaches adds one level above `level`
       * (default 160 → T3, 180 → T4). Never above T4: T5 needs the Throne itself. Empty = one flat level.
       */
      steps: number[];
      months: number;
    };
    windowMonths: number;
    provisional: boolean;
    /**
     * How plate levels become ARM. 'linear' (before Dec 2026): 40 + (sum − 3) × 59 ÷ 12, so all L3 = 70.
     * 'kilian' (Dec 2026): the plates are averaged with `weights` (ankle, calf, control) and the weakest plate
     * counted `weakestWeight` more times, then put on a curve, ARM = 40 + 59 × ((E − 1) ÷ 4)^curve, so all L3 ≈ 60,
     * all L4 ≈ 77 and only all L5 (an elite mountain runner) reaches 99.
     */
    scale: 'linear' | 'kilian';
    kilian: { weights: [number, number, number]; weakestWeight: number; curve: number };
  };

  ovr: {
    /** Fewer unlocked stats than this → OVR shows "—". */
    minUnlocked: number;
    /**
     * Evidence-weighted OVR. Every separate result behind an unlocked stat is a piece of evidence (n in total,
     * weighted). The stats are averaged, each in proportion to its own confidence c = n_stat ÷ (n_stat + halfResults),
     * and that average is trusted only as far as the evidence goes:
     * OVR = priorScore + proven × (average − priorScore), proven = n ÷ (n + ovrHalfResults).
     * This is the standard small-sample correction (regression to the mean, as in empirical-Bayes and
     * Glicko-style ratings): one run is a first estimate, not a proven level. Off: the plain average.
     */
    evidence: {
      enabled: boolean;
      /** The score assumed before there is evidence: about a 40% age grade, an untrained pupil. */
      priorScore: number;
      /** Results at which a single stat is half proven (its weight in the average). */
      halfResults: number;
      /** Results, across all stats, at which the OVR is half proven. */
      ovrHalfResults: number;
      /** A place with no time (the Green Long Ducker) counts as this fraction of a result. */
      placeOnlyWeight: number;
      /** A result at an unofficial event (a stopwatch time trial, a training relay). */
      unofficialWeight: number;
      /** An effort shorter than shortEffortKm of effort says less about a distance runner. */
      shortEffortKm: number;
      shortEffortWeight: number;
      /** Results older than this many months count for less. */
      olderThanMonths: number;
      olderWeight: number;
      /** Proven share (0–1) below which the OVR is marked as a first estimate, and above which it is proven. */
      estimateBelow: number;
      provenFrom: number;
    };
    /**
     * Unlocking a stat never lowers OVR. A new stat (fewer than newStatResults results behind it) counts in
     * the OVR only when it lifts it; once it has newStatResults results it is part of the runner's profile
     * and always counts, like every established stat. So a first nav run or a first ARM test is never a loss.
     * Off: every unlocked stat counts from its first result.
     */
    newStatNeverCosts: boolean;
    newStatResults: number;
  };

  tiers: {
    silverMin: number;
    goldMin: number;
    goldMinCaps: number;
    iconMinCaps: number;
    iconMinRace: number;
  };

  inForm: {
    days: number;
  };

  /** Winter Mode (top-up sessions over the holidays and the snow season). See src/engine/winter.ts. */
  winter: {
    /** Sessions a pupil needs in a winter week, at least one of them a run (outdoors or treadmill). */
    sessionsPerWeek: number;
    /** The same for staff (the coach's own maintenance target). */
    staffSessionsPerWeek: number;
    /** A session shorter than this does not count (armour: armourMinMinutes). */
    minRunMinutes: number;
    armourMinMinutes: number;
    /** Weeks the app lets slide per winter without breaking the flame (Duolingo's freeze, equipped in advance). */
    restPasses: number;
    /** A kept winter week counts as a streak week in the main streak (missed holiday weeks still never break it). */
    countsTowardStreak: boolean;
    /** Weeks kept, as a share of winter weeks so far, to be "spring ready". */
    springReadyShare: number;
    /** No run for this many days: the first week back is easy, at most firstBackMinutes a session. */
    returnAfterDays: number;
    firstBackMinutes: number;
    /** This week's running minutes above spikeRatio × the average of the previous 4 weeks (and above spikeMinMinutes): ease off. */
    spikeRatio: number;
    spikeMinMinutes: number;
    /** Running minutes in one week above this (pupils) is flagged to the coach. */
    weeklyMinutesFlag: number;
    /** Soreness at or above this: the next session should be armour, not a run. At or above painFlag: tell the coach. */
    sorenessSwap: number;
    painFlag: number;
    /** Soreness at or above sorenessSwap in the heel or knee goes to the coach for these year groups (growth plates). */
    growthYears: string[];
    /** Treadmill incline (%) that makes belt pace roughly match outdoor pace (Jones & Doust 1996). */
    treadmillInclinePct: number;

    // ---- White Season (Dec–Apr gym programme, src/engine/white.ts). Gym sessions never change a rating. ----
    /** White Season rules on. Config versions from before White Season read as off (their ratings reproduce). */
    whiteEnabled: boolean;
    /** The season calendar: counted term weeks and neutral holiday weeks, each listed by its Monday. */
    season: WhiteSeason;
    /** The laminated workout cards. A tierless card (e.g. run outside) takes no tier digit. */
    cards: WinterCard[];
    /** Names of tiers 1, 2, 3 (Base, Mid, Summit). Tier 3 needs a Summit pass. */
    tierNames: string[];
    slogan: string;
    /** At most this many credited sessions per week (and at most 1 per date). */
    weeklyCap: number;
    /** Credited sessions on at least this many different dates make a qualifying week. */
    minDaysPerWeek: number;
    /**
     * How Winter Form talks to pupils. 'readiness' (default from Dec 2026): Spring Trail Readiness, what the
     * next session adds, no "cooling" pop-ups. 'loss': the original honest-loss wording (frost, what fades).
     */
    framing?: 'readiness' | 'loss';
    /** Self recovery freezes (RF) honoured per half-term. */
    selfRfPerHalfTerm: number;
    /** Consecutive non-qualifying, non-neutral weeks that are frosted (held) before the next one breaks the streak. */
    missGraceWeeks: number;
    /** Team km per credited session on the Winter Ekiden board. null until the coach confirms it at launch. */
    kmPerSession: number | null;
    /** Stations along the route with cumulative km; dayFinish marks the end of Day 1. */
    route: RouteStation[];
    /** Coach radar: this many sessions logged in one week is flagged (a check for compulsive training). */
    radarSessionsFlag: number;
    /** Coach radar: no credited session in this many counted weeks. */
    radarQuietWeeks: number;
    /** Holiday Hero badge: credited sessions in one holiday. */
    holidayHeroSessions: number;
    /** Weekly Teams post templates (one per week, in rotation). Placeholders in braces. */
    postTemplates: string[];
    /** Used instead when this week's cards are fewer than last week's (built on {kmTotal}). */
    postTotalTemplates: string[];
    postMaxWords: number;
  };

  streak: {
    milestones: number[];
    /** Freezes allowed per half-term. */
    freezesPerHalfTerm: number;
    /** A verified treadmill session keeps the week's streak going, like a Circuit run. */
    treadmillCounts: boolean;
  };

  treadmill: {
    /**
     * A verified treadmill run at least end.longRunMinKmEff of effort (distance + incline as climb) feeds END,
     * age-graded like a long run. Shorter sessions keep the streak and count for the km club only.
     */
    feedsEnd: boolean;
    /**
     * The school treadmills' calorie constant (see treadmill/kcal.ts), set by the coach's calibration. Missing:
     * ACSM with a 70 kg Quick Start default.
     */
    kcal?: { kg: number; gross: boolean; climbFactor: number; calibratedOn?: string };
    /** Treadmill km club badges: total verified treadmill km. */
    kmMilestones: number[];
    /** A log is flagged (not refused) outside these. */
    minKm: number;
    maxSpeedKmh: number;
    maxInclinePct: number;
    /** Logs dated more than this many days ago are refused on the pupil page. */
    maxDaysOld: number;
  };

  surge: {
    exponent: number;
    racedEarlierFactor: number;
    baselineDays: number;
    bronzePct: number;
    goldPct: number;
    sanityMedianPct: number;
    sanityOffsetPct: number;
    /**
     * The sanity gate applies only to groups (same event and leg distance) with at least this many legs
     * that have a baseline. A lone runner would otherwise be their own median and could never medal.
     */
    sanityMinLegs: number;
  };

  handicap: {
    roundSec: number;
  };

  badges: {
    /** Distance badge thresholds in km (first verified run at or beyond). Ultra is strictly greater than ultraKm. */
    distances: { key: string; label: string; km: number }[];
    ultraKm: number;
    mountainClimbM: number;
  };

  avatarUnlocks: {
    navCompass: number;
    navCompassFloat: number;
    armGuards: number;
    armGlow: number;
    spdLines: number;
    spdLightning: number;
    clbWings: number;
    dscDust: number;
    sashCaps: number;
    goldSashCaps: number;
    headbandStreak: number;
  };

  input: {
    /** Pace sanity (s/km): faster than this is flagged implausible. 2:30/km. */
    fastestPaceSecPerKm: number;
    /** Slower than this is flagged implausible. 12:00/km. */
    slowestPaceSecPerKm: number;
    /** Jaro–Winkler threshold for fuzzy suggestions. */
    fuzzyThreshold: number;
    /** Distance assumed for a parkrun entered without one (km). */
    parkrunDefaultKm: number;
    /** Any parsed time outside this range is rejected with a warning. */
    minTimeSec: number;
    maxTimeSec: number;
  };

  boards: {
    topN: number;
  };

  /** Next-5K prediction and targets (src/engine/predict.ts). */
  predict: import('./predict').PredictConfig;

  backup: {
    reminderDays: number;
  };

  /** Reading GPX files (src/engine/gpx.ts): smoothing and what counts as a climb. Only the summary is kept. */
  gpx: import('./gpx').GpxOptions;
}

export const DEFAULT_CONFIG: Config = {
  version: 1,
  createdAt: '2026-10-22T00:00:00.000Z',
  note: 'Initial defaults from Build Spec v1',

  ageGrade: {
    table: 'alan_jones_2025',
    subMile: 'world_record_curve',
    fallback: {
      open5kSec: { M: 769, F: 834 },
      expShort: 1.1,
      expLong: 1.06,
      ageFactors: {
        M: { 10: 0.837, 11: 0.855, 12: 0.882, 13: 0.91, 14: 0.94, 15: 0.966, 16: 0.985, 17: 0.994, 18: 1, 30: 1, 35: 0.985, 40: 0.955, 45: 0.92, 50: 0.885, 55: 0.848, 60: 0.81 },
        F: { 10: 0.855, 11: 0.878, 12: 0.905, 13: 0.93, 14: 0.952, 15: 0.968, 16: 0.982, 17: 0.992, 18: 1, 30: 1, 35: 0.982, 40: 0.952, 45: 0.915, 50: 0.875, 55: 0.835, 60: 0.795 },
      },
    },
  },

  age: {
    yearGroupAgeOnSept1: { Y7: 11, Y8: 12, Y9: 13, Y10: 14, Y11: 15, Y12: 16, Y13: 17 },
    midYearOffset: 0.5,
    staffDefaultAge: 30,
    academicYearStartMonth: 9,
    academicYearStartDay: 1,
    fixedReferenceAge: 25,
    fixedReferenceKm: 5,
  },

  runScore: { anchorAG: 0.8, min: 40, max: 99 },

  freshness: { decayGraceMonths: 6, decayPointsPerMonth: 1, expireMonths: 24 },

  growthShield: { enabled: true, margin: 2, windowMonths: 12 },

  race: { weights3: [0.5, 0.3, 0.2], weights2: [0.6, 0.4] },

  // 3.5, not 3.0: the coach's own example (a 3 km race with 40 m of climb = 3.4 km effort) counts for SPD.
  spd: { allowRaces: true, raceMaxKmEff: 3.5 },

  clb: {
    allowRaces: true,
    raceMinClimbM: 150,
    raceMinClimbPerKm: 50,
    bigClimb: { enabled: true, minClimbM: 500, minPerKm: 20 },
    vertical: { enabled: true, pivotM: 150, kappa: 0.005, maxCredit: 1.15, withDurability: true },
    split: { enabled: true, kmPer100m: 0.8, minGainM: 150 },
  },

  end: {
    allowLongRuns: true,
    longRunMinKmEff: 5.0,
    // Provisional, attributed to Tomkinson et al. 2017 (BJSM) international 20 m shuttle run norms.
    // Columns: P5, P10, P20, P30, P40, P50, P60, P70, P80, P90, P95. Needs checking against the paper.
    bleepTable: {
      M: {
        11: [9, 15, 22, 27, 31, 36, 40, 45, 51, 60, 67],
        12: [9, 16, 24, 29, 34, 39, 45, 50, 57, 67, 75],
        13: [11, 18, 26, 33, 39, 44, 50, 56, 64, 75, 84],
        14: [13, 20, 29, 36, 43, 48, 55, 62, 70, 81, 92],
        15: [14, 22, 31, 39, 45, 52, 58, 66, 74, 86, 97],
        16: [15, 23, 33, 41, 48, 54, 61, 69, 78, 91, 102],
        17: [16, 25, 35, 43, 50, 57, 64, 72, 81, 95, 107],
        18: [17, 26, 37, 45, 52, 60, 67, 75, 84, 99, 112],
      },
      F: {
        11: [6, 11, 16, 21, 24, 28, 31, 35, 40, 46, 52],
        12: [5, 10, 16, 21, 25, 28, 32, 36, 41, 48, 54],
        13: [5, 10, 17, 21, 25, 29, 33, 37, 42, 50, 56],
        14: [5, 10, 17, 21, 25, 29, 33, 38, 43, 50, 57],
        15: [5, 10, 17, 22, 26, 30, 34, 38, 44, 51, 58],
        16: [5, 10, 17, 22, 26, 30, 34, 39, 44, 52, 59],
        17: [5, 11, 17, 22, 26, 30, 35, 39, 45, 53, 60],
        18: [5, 11, 17, 22, 26, 30, 35, 40, 46, 54, 61],
      },
    },
    bleepMinAge: 11,
    bleepMaxAge: 18,
    bleepBase: 40,
    bleepSlope: 0.59,
    bleepCapAtP95: 96,
    bleepTopMultiplier: 1.2,
    bleepTopScore: 99,
    bleepProvisional: false,
    durability: { enabled: true, pivotKm: 5, typicalExponent: 1.15, kappa: 0.015, maxCredit: 1.5 },
  },

  nav: { allowance: 1.15, penaltySecPerError: 120, maxErrors: 3, refRaceMaxKmEff: 5, effAtMin: 0.5, riegelExponent: 1.06, provisional: false },

  // Season 0 (Nov 2026): calf one level harder (outside audit, 17 Nov), the Throne replaces the Stork.
  arm: {
    ankleCm: [5, 8, 10, 12, 14],
    // Rescaled after the first two groups (19 Nov 2026): pupils' counts ran from 11 to 200, so 35 for L5 meant nothing.
    // Raised again with the Kilian scale (Dec 2026): L5 is an elite mountain runner's calf, not a good pupil's.
    calfReps: [20, 35, 50, 75, 100],
    plate3: 'control',
    storkSec: [5, 10, 20, 30],
    hopGateCm: 120,
    calfRepCap: 150,
    throneSeatsCm: [61, 51, 42, 30.5, 19.5],
    protocol: 'ARM-S0-v2',
    interim: { enabled: true, level: 2, hopCm: 120, steps: [160, 180], months: 6 },
    windowMonths: 12,
    provisional: false,
    scale: 'kilian',
    kilian: { weights: [1, 2, 2], weakestWeight: 1, curve: 1.6 },
  },

  ovr: {
    minUnlocked: 2,
    evidence: { enabled: true, priorScore: 50, halfResults: 1.5, ovrHalfResults: 1.5, placeOnlyWeight: 0.5, unofficialWeight: 0.75, shortEffortKm: 1, shortEffortWeight: 0.5, olderThanMonths: 12, olderWeight: 0.5, estimateBelow: 0.5, provenFrom: 0.75 },
    newStatNeverCosts: true,
    newStatResults: 2,
  },

  tiers: { silverMin: 65, goldMin: 75, goldMinCaps: 1, iconMinCaps: 3, iconMinRace: 85 },

  inForm: { days: 7 },

  streak: { milestones: [4, 8, 12, 20], freezesPerHalfTerm: 1, treadmillCounts: true },

  treadmill: { feedsEnd: true, kmMilestones: [10, 25, 50, 100, 200], minKm: 1, maxSpeedKmh: 22, maxInclinePct: 15, maxDaysOld: 14 },

  winter: {
    sessionsPerWeek: 2,
    staffSessionsPerWeek: 3,
    minRunMinutes: 15,
    armourMinMinutes: 10,
    restPasses: 1,
    countsTowardStreak: true,
    springReadyShare: 0.75,
    returnAfterDays: 14,
    firstBackMinutes: 20,
    spikeRatio: 1.5,
    spikeMinMinutes: 60,
    weeklyMinutesFlag: 240,
    sorenessSwap: 4,
    painFlag: 6,
    growthYears: ['Y7', 'Y8', 'Y9', 'Y10'],
    treadmillInclinePct: 1,
    ...WHITE_DEFAULTS,
  },

  surge: {
    exponent: 1.1,
    racedEarlierFactor: 1.02,
    baselineDays: 90,
    bronzePct: 3.0,
    goldPct: 5.0,
    sanityMedianPct: 2.0,
    sanityOffsetPct: 0.7,
    sanityMinLegs: 3,
  },

  handicap: { roundSec: 5 },

  badges: {
    distances: [
      { key: '5k', label: 'First 5K', km: 5 },
      { key: '10k', label: 'First 10K', km: 10 },
      { key: 'half', label: 'First half marathon', km: 21.0975 },
      { key: 'marathon', label: 'First marathon', km: 42.195 },
    ],
    ultraKm: 42.2,
    mountainClimbM: 1000,
  },

  avatarUnlocks: {
    navCompass: 70,
    navCompassFloat: 85,
    // Kilian scale (Dec 2026): all plates at level 3 (was 70 on the linear scale) and all at level 4 (was 85).
    armGuards: 59,
    armGlow: 77,
    spdLines: 70,
    spdLightning: 85,
    clbWings: 75,
    dscDust: 75,
    sashCaps: 1,
    goldSashCaps: 3,
    headbandStreak: 8,
  },

  input: {
    fastestPaceSecPerKm: 150,
    slowestPaceSecPerKm: 720,
    fuzzyThreshold: 0.88,
    parkrunDefaultKm: 5,
    minTimeSec: 20,
    maxTimeSec: 48 * 3600,
  },

  boards: { topN: 10 },

  predict: DEFAULT_PREDICT_VALUES,

  backup: { reminderDays: 7 },

  gpx: { ...GPX_DEFAULTS },
};

/** The current config is the highest version in the list (falls back to defaults). */
export function currentConfig(configs: Config[] | undefined): Config {
  if (!configs || configs.length === 0) return DEFAULT_CONFIG;
  // Stored versions from an older app may lack constants added since: fill them from the defaults.
  return withDefaults(configs.reduce((a, b) => (b.version > a.version ? b : a)));
}

/** Marks the go-live config version (go-live plan 2). */
export const GO_LIVE_MIGRATION = 'go-live-2026-11';
export const GO_LIVE_NOTE = 'Go-live: provisional markers removed';

/**
 * One-off go-live migration (plan 2): if the current stored config still marks the bleep table, NAV or ARM
 * provisional, return a new version with those markers off, so the change shows in the version history.
 * Runs at most once: a store that already holds the go-live version is left alone, so a coach who turns a
 * marker back on later keeps it. Returns undefined when nothing needs doing.
 */
export function goLiveMigration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === GO_LIVE_MIGRATION)) return undefined;
  const cur = currentConfig(configs);
  if (!cur.end.bleepProvisional && !cur.nav.provisional && !cur.arm.provisional) return undefined;
  const draft = cloneConfig(cur);
  draft.end.bleepProvisional = false;
  draft.nav.provisional = false;
  draft.arm.provisional = false;
  return { ...nextConfigVersion(cur, draft, createdAt, GO_LIVE_NOTE), migration: GO_LIVE_MIGRATION };
}

/** Marks the version that brought in evidence-weighted OVR and the sub-mile standards. */
export const EVIDENCE_MIGRATION = 'evidence-2026-11';
export const EVIDENCE_NOTE = 'Evidence-weighted OVR; standards below 1 mile follow the world-record curve';

/**
 * One-off: a store created before these rules gets a new config version with them switched on, so the change
 * is in the version history and the earlier versions keep the rules they were made with. Runs at most once.
 */
export function evidenceMigration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === EVIDENCE_MIGRATION)) return undefined;
  const on = (c: Config) => c.ovr.evidence.enabled && c.ageGrade.subMile === 'world_record_curve';
  // A store first created with these rules has them in its first version: nothing to migrate (and a coach
  // who later switches them off keeps that choice).
  const first = withDefaults(configs.reduce((a, b) => (b.version < a.version ? b : a)));
  const cur = currentConfig(configs);
  if (on(first) || on(cur)) return undefined;
  const draft = cloneConfig(cur);
  draft.ageGrade.subMile = DEFAULT_CONFIG.ageGrade.subMile;
  draft.ovr.evidence = { ...DEFAULT_CONFIG.ovr.evidence };
  return { ...nextConfigVersion(currentConfig(configs), draft, createdAt, EVIDENCE_NOTE), migration: EVIDENCE_MIGRATION };
}

/**
 * A stored version from before the evidence rules is read with them off, so its ratings can be reproduced.
 * (withDefaults would otherwise fill the new keys with today's defaults.)
 */
function legacyRules(stored: Partial<Config>): Partial<Config> {
  // Versions from before the progressive END and CLB rules (Dec 2026) are read with them off.
  // (A version with no clb or end block at all is older still: the same.)
  if ((stored.end as Partial<Config['end']> | undefined)?.durability === undefined) stored = { ...stored, end: { ...DEFAULT_CONFIG.end, ...(stored.end as Config['end']), durability: { ...DEFAULT_CONFIG.end.durability, enabled: false } } };
  if ((stored.clb as Partial<Config['clb']> | undefined)?.vertical === undefined) {
    const d = DEFAULT_CONFIG.clb;
    stored = { ...stored, clb: { ...d, ...(stored.clb as Config['clb']), bigClimb: { ...d.bigClimb, enabled: false }, vertical: { ...d.vertical, enabled: false }, split: { ...d.split, enabled: false } } };
  }
  // Versions from before the Kilian scale (Dec 2026) turn ARM levels into a score the linear way.
  if (stored.arm && (stored.arm as Partial<Config['arm']>).scale === undefined) stored = { ...stored, arm: { ...(stored.arm as Config['arm']), scale: 'linear', kilian: { ...DEFAULT_CONFIG.arm.kilian } } };
  // Versions from before White Season (Dec 2026) are read with it off, so their ratings reproduce.
  if (stored.winter && (stored.winter as Partial<Config['winter']>).season === undefined) stored = { ...stored, winter: { ...DEFAULT_CONFIG.winter, ...stored.winter, whiteEnabled: false } };
  // Versions from before the race rule in the 5K prediction (18 Nov 2026) are read with it off.
  let raced: Partial<Config> =
    stored.predict?.raceOnlyRuledOutByLonger === undefined
      ? { ...stored, predict: { ...DEFAULT_PREDICT_VALUES, ...stored.predict, raceOnlyRuledOutByLonger: false } }
      : stored;
  // Versions from before the hop ladder (19 Nov 2026, evening) give one flat interim level, as they did then.
  if (raced.arm?.interim && (raced.arm.interim as Partial<Config['arm']['interim']>).steps === undefined) raced = { ...raced, arm: { ...raced.arm, interim: { ...raced.arm.interim, steps: [] } } };
  // Versions from before ARM Season 0 (19 Nov 2026) score the third plate from the stork, as they did then.
  const c: Partial<Config> = raced.arm && raced.arm.plate3 === undefined ? { ...raced, arm: { ...DEFAULT_CONFIG.arm, ...raced.arm, plate3: 'balance', interim: { ...DEFAULT_CONFIG.arm.interim, enabled: false } } } : raced;
  // Versions from before the engagement rules (Nov 2026) are read with them off, likewise.
  const engaged: Partial<Config> =
    c.ovr && c.ovr.newStatNeverCosts === undefined
      ? { ...c, ovr: { ...c.ovr, newStatNeverCosts: false }, streak: { ...(c.streak as Config['streak']), treadmillCounts: c.streak?.treadmillCounts ?? false }, treadmill: { ...DEFAULT_CONFIG.treadmill, ...c.treadmill, feedsEnd: c.treadmill?.feedsEnd ?? false } }
      : c;
  if (engaged.ovr?.evidence && engaged.ageGrade?.subMile) return engaged;
  return {
    ...engaged,
    ageGrade: { ...(engaged.ageGrade as Config['ageGrade']), subMile: engaged.ageGrade?.subMile ?? 'extrapolate' },
    ovr: { ...(engaged.ovr as Config['ovr']), evidence: engaged.ovr?.evidence ?? { ...DEFAULT_CONFIG.ovr.evidence, enabled: false } },
  };
}

/** Marks the version that brought in "a new stat never lowers OVR" and treadmill sessions in streaks. */
export const ENGAGEMENT_MIGRATION = 'engagement-2026-11';
export const ENGAGEMENT_NOTE = 'A new stat never lowers OVR; treadmill sessions keep the weekly streak, and long ones feed END';

/** One-off, as evidenceMigration: switches both rules on in a new version, once, for a store made before them. */
export function engagementMigration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === ENGAGEMENT_MIGRATION)) return undefined;
  const on = (c: Config) => c.ovr.newStatNeverCosts && c.streak.treadmillCounts && c.treadmill.feedsEnd;
  const first = withDefaults(configs.reduce((a, b) => (b.version < a.version ? b : a)));
  const cur = currentConfig(configs);
  if (on(first) || on(cur)) return undefined;
  const draft = cloneConfig(cur);
  draft.ovr.newStatNeverCosts = true;
  draft.streak.treadmillCounts = true;
  draft.treadmill.feedsEnd = true;
  return { ...nextConfigVersion(cur, draft, createdAt, ENGAGEMENT_NOTE), migration: ENGAGEMENT_MIGRATION };
}

/** Marks the version in which a short result can no longer rule out an official race in the 5K prediction. */
export const RACE_ANCHOR_MIGRATION = 'race-anchor-2026-11';
export const RACE_ANCHOR_NOTE = '5K prediction: only a result at least as long can mark an official race as not a full effort';

/** One-off, as engagementMigration: switches the race rule on in a new version, once, for a store made before it. */
export function raceAnchorMigration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === RACE_ANCHOR_MIGRATION)) return undefined;
  const on = (c: Config) => c.predict.raceOnlyRuledOutByLonger;
  const first = withDefaults(configs.reduce((a, b) => (b.version < a.version ? b : a)));
  const cur = currentConfig(configs);
  if (on(first) || on(cur)) return undefined;
  const draft = cloneConfig(cur);
  draft.predict.raceOnlyRuledOutByLonger = true;
  return { ...nextConfigVersion(cur, draft, createdAt, RACE_ANCHOR_NOTE), migration: RACE_ANCHOR_MIGRATION };
}

/** The calf scale of 19 Nov 2026 (after the first two Season 0 groups), before the Kilian scale. */
export const ARM_CALF_NOV: { reps: Config['arm']['calfReps']; cap: number } = { reps: [15, 25, 35, 50, 70], cap: 100 };

/** Marks the version that brought in ARM Season 0 (the Throne, calf levels one step harder). */
export const ARM_S0_MIGRATION = 'arm-s0-2026-11';
export const ARM_S0_NOTE = 'ARM Season 0: the Throne (CONTROL) replaces the Stork; calf levels 15 · 25 · 35 · 50 · 70 reps, counted up to 100';

/**
 * One-off, as the migrations above: a store whose current version still scores the stork gets a new version with
 * the Season 0 ARM rules (calf thresholds, the CONTROL plate, seat heights, the interim hop rule). Ankle levels are
 * unchanged. Earlier versions keep their thresholds, so their ARM ratings are reproduced.
 */
export function armS0Migration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === ARM_S0_MIGRATION)) return undefined;
  const cur = currentConfig(configs);
  if (cur.arm.plate3 === 'control') return undefined;
  const draft = cloneConfig(cur);
  const d = DEFAULT_CONFIG.arm;
  // The calf scale of the day; armKilianMigration then moves it on with the rest of the Kilian rules.
  draft.arm = { ...draft.arm, calfReps: [...ARM_CALF_NOV.reps], plate3: 'control', calfRepCap: ARM_CALF_NOV.cap, throneSeatsCm: [...d.throneSeatsCm], protocol: d.protocol, interim: { ...d.interim } };
  return { ...nextConfigVersion(cur, draft, createdAt, ARM_S0_NOTE), migration: ARM_S0_MIGRATION };
}

/** Marks the version that rescaled the Wall after the first two Season 0 groups. */
export const ARM_CALF_MIGRATION = 'arm-calf-2026-11';
export const ARM_CALF_NOTE = 'ARM calf rescaled after the first two groups: levels 15 · 25 · 35 · 50 · 70 reps, counted up to 100';

/**
 * One-off: a store that already took the first Season 0 version (calf 15–35, counted up to 40) gets the rescaled
 * Wall. A store whose calf numbers were edited by hand keeps them. Runs at most once.
 */
export function armCalfMigration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === ARM_CALF_MIGRATION)) return undefined;
  const cur = currentConfig(configs);
  if (cur.arm.plate3 !== 'control') return undefined;
  if (JSON.stringify(cur.arm.calfReps) !== JSON.stringify([15, 20, 25, 30, 35]) || cur.arm.calfRepCap !== 40) return undefined;
  const draft = cloneConfig(cur);
  draft.arm.calfReps = [...ARM_CALF_NOV.reps];
  draft.arm.calfRepCap = ARM_CALF_NOV.cap;
  return { ...nextConfigVersion(cur, draft, createdAt, ARM_CALF_NOTE), migration: ARM_CALF_MIGRATION };
}

/** Marks the version that brought in the hop ladder for interim control levels. */
export const ARM_LADDER_MIGRATION = 'arm-hop-ladder-2026-11';
export const ARM_LADDER_NOTE = 'ARM interim control from the hop ladder (120 cm T2, 160 cm T3, 180 cm T4); L6 timed calf counted 1 s = 1 bounce';

/** One-off: a Season 0 store with a flat interim level gets the hop ladder. A ladder edited by hand is kept. */
export function armLadderMigration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === ARM_LADDER_MIGRATION)) return undefined;
  const cur = currentConfig(configs);
  if (cur.arm.plate3 !== 'control' || cur.arm.interim.steps.length > 0) return undefined;
  const draft = cloneConfig(cur);
  draft.arm.interim.steps = [...DEFAULT_CONFIG.arm.interim.steps];
  return { ...nextConfigVersion(cur, draft, createdAt, ARM_LADDER_NOTE), migration: ARM_LADDER_MIGRATION };
}

/** Marks the version that brought in White Season (the Dec–Apr gym programme). */
export const WHITE_MIGRATION = 'white-season-2026-12';
export const WHITE_NOTE = 'White Season 2026–27: gym streak, Winter Shield, Winter Ekiden board (gym sessions never change a rating)';

/** One-off: a store whose current version has no White Season gets a new version with it on. Runs at most once. */
export function whiteMigration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === WHITE_MIGRATION)) return undefined;
  const cur = currentConfig(configs);
  const stored = configs.reduce((a, b) => (b.version > a.version ? b : a));
  if ((stored.winter as Partial<Config['winter']> | undefined)?.season !== undefined) return undefined;
  const draft = cloneConfig(cur);
  draft.winter = { ...draft.winter, ...cloneConfig({ winter: WHITE_DEFAULTS } as unknown as Config).winter, whiteEnabled: true };
  return { ...nextConfigVersion(cur, draft, createdAt, WHITE_NOTE), migration: WHITE_MIGRATION };
}

/** Marks the version that brought in the durability and vertical credits for END and CLB. */
export const PROGRESSIVE_MIGRATION = 'end-clb-progressive-2026-12';
export const PROGRESSIVE_NOTE = 'END and CLB: longer races and bigger climbs earn progressively more (durability and vertical credits); big mountain races and GPX climbs feed CLB';

/** One-off: switches the progressive END and CLB rules on in a new version, once, for a store made before them. */
export function progressiveMigration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === PROGRESSIVE_MIGRATION)) return undefined;
  // A store that has ever had these rules on (from the start, or switched off by hand since) is left alone. The
  // test is "ever on", not "present": a migration earlier in the same load copies the off switch into its version.
  if (configs.some((c) => (c.end as Partial<Config['end']> | undefined)?.durability?.enabled === true)) return undefined;
  const cur = currentConfig(configs);
  const draft = cloneConfig(cur);
  draft.end.durability = { ...DEFAULT_CONFIG.end.durability };
  draft.clb.bigClimb = { ...DEFAULT_CONFIG.clb.bigClimb };
  draft.clb.vertical = { ...DEFAULT_CONFIG.clb.vertical };
  draft.clb.split = { ...DEFAULT_CONFIG.clb.split };
  return { ...nextConfigVersion(cur, draft, createdAt, PROGRESSIVE_NOTE), migration: PROGRESSIVE_MIGRATION };
}

/** Marks the version that put ARM on the Kilian scale. */
export const ARM_KILIAN_MIGRATION = 'arm-kilian-2026-12';
export const ARM_KILIAN_NOTE = 'ARM on the Kilian scale: plates averaged (calf and control count double, the weakest plate once more) on a curve, so all L3 = 59, all L4 = 77 and only all L5 reaches 99; calf levels 20 · 35 · 50 · 75 · 100 reps, counted up to 150';

/**
 * One-off: a store whose current version still scores ARM linearly gets the Kilian scale. Calf thresholds that
 * are still the 19 Nov defaults (15 · 25 · 35 · 50 · 70, counted up to 100) move to the new ones; calf numbers
 * edited by hand are kept. Earlier versions keep their rules, so earlier ARM ratings are reproduced.
 */
export function armKilianMigration(configs: Config[] | undefined, createdAt: string): Config | undefined {
  if (!configs || configs.length === 0) return undefined;
  if (configs.some((c) => c.migration === ARM_KILIAN_MIGRATION)) return undefined;
  // Ever on the Kilian scale (as in progressiveMigration: "ever on", not "present") → left alone.
  if (configs.some((c) => (c.arm as Partial<Config['arm']> | undefined)?.scale === 'kilian')) return undefined;
  const cur = currentConfig(configs);
  const draft = kilianRules(cur);
  return { ...nextConfigVersion(cur, draft, createdAt, ARM_KILIAN_NOTE), migration: ARM_KILIAN_MIGRATION };
}

/**
 * `c` with the Kilian scale on (what armKilianMigration writes): the scale and its weights, and the calf levels and
 * avatar thresholds when they are still the 19 Nov defaults (numbers edited by hand are kept). The avatar's ankle
 * guards and armour glow keep their meaning (all plates at level 3, all at level 4), so no one loses an item.
 */
export function kilianRules(c: Config): Config {
  const out = cloneConfig(c);
  out.arm.scale = 'kilian';
  out.arm.kilian = { ...DEFAULT_CONFIG.arm.kilian, weights: [...DEFAULT_CONFIG.arm.kilian.weights] };
  if (JSON.stringify(c.arm.calfReps) === JSON.stringify(ARM_CALF_NOV.reps) && c.arm.calfRepCap === ARM_CALF_NOV.cap) {
    out.arm.calfReps = [...DEFAULT_CONFIG.arm.calfReps];
    out.arm.calfRepCap = DEFAULT_CONFIG.arm.calfRepCap;
  }
  if (c.avatarUnlocks.armGuards === 70 && c.avatarUnlocks.armGlow === 85) {
    out.avatarUnlocks.armGuards = DEFAULT_CONFIG.avatarUnlocks.armGuards;
    out.avatarUnlocks.armGlow = DEFAULT_CONFIG.avatarUnlocks.armGlow;
  }
  return out;
}

/** The ARM rules as they were before Season 0 (stork balance plate, calf 10–30). For tests and comparisons. */
export function preArmS0Rules(c: Config): Config {
  const out = cloneConfig(c);
  out.arm.calfReps = [10, 15, 20, 25, 30];
  out.arm.storkSec = [5, 10, 20, 30];
  out.arm.plate3 = 'balance';
  out.arm.interim.enabled = false;
  out.arm.scale = 'linear';
  return out;
}

/** The ARM rules of 19 Nov 2026 (linear scale, calf 15–70 counted up to 100). For tests and comparisons. */
export function preKilianRules(c: Config): Config {
  const out = cloneConfig(c);
  out.arm.scale = 'linear';
  out.avatarUnlocks.armGuards = 70;
  out.avatarUnlocks.armGlow = 85;
  out.arm.calfReps = [...ARM_CALF_NOV.reps];
  out.arm.calfRepCap = ARM_CALF_NOV.cap;
  return out;
}

/** The END and CLB rules before Dec 2026 (plain age grade, 50 m/km for CLB, no GPX climbs). For tests and comparisons. */
export function preProgressiveRules(c: Config): Config {
  const out = cloneConfig(c);
  out.end.durability.enabled = false;
  out.clb.bigClimb.enabled = false;
  out.clb.vertical.enabled = false;
  out.clb.split.enabled = false;
  return out;
}

/** The rules as they were before November 2026 (plain-average OVR, mile–5 km slope below the mile). */
export function preEvidenceRules(c: Config): Config {
  const out = cloneConfig(c);
  out.ageGrade.subMile = 'extrapolate';
  out.ovr.evidence.enabled = false;
  return out;
}

/** Deep clone a config for editing. */
export function cloneConfig(c: Config): Config {
  return JSON.parse(JSON.stringify(c)) as Config;
}

/** Create the next version from an edited draft. */
export function nextConfigVersion(previous: Config, draft: Config, createdAt: string, note?: string): Config {
  const next: Config = { ...cloneConfig(draft), version: previous.version + 1, createdAt, note };
  delete next.migration; // only the version a migration created carries its marker
  return next;
}

/**
 * Fill in any keys missing from a stored/imported config with defaults (forward compatibility when
 * new constants are added in later versions of the app).
 */
export function withDefaults(c: Partial<Config>): Config {
  const merge = (def: unknown, val: unknown): unknown => {
    if (val === undefined) return def;
    if (def && typeof def === 'object' && !Array.isArray(def) && val && typeof val === 'object' && !Array.isArray(val)) {
      const out: Record<string, unknown> = { ...(val as Record<string, unknown>) };
      for (const k of Object.keys(def as Record<string, unknown>)) out[k] = merge((def as Record<string, unknown>)[k], (val as Record<string, unknown>)[k]);
      return out;
    }
    return val;
  };
  return merge(DEFAULT_CONFIG, legacyRules(c)) as Config;
}
