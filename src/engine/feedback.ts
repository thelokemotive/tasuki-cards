// Pupil feedback ("Built with the squad: v1 field testers"). One way only: pupils tell the coach how a workout
// felt and what works or breaks in the app; nothing is ever sent back, so there is no conversation (the
// safeguarding rule against private adult–child messaging still holds). Notes are short and scoped to
// workouts and the app, with a notice that they are not checked live. Not anonymous: the coach sees who sent
// each one. No location: the device line is only the browser, the system and the screen size.
// firestore.rules checks every field of the `feedback` collection against these same limits.
export const FEELS = {
  too_easy: 'Too easy',
  just_right: 'Just right',
  tough: 'Tough',
  too_hard: 'Too hard',
  not_finished: "Couldn't finish",
} as const;
export type Feel = keyof typeof FEELS;

export const CATEGORIES = {
  music_chime: 'Music / chime',
  timer: 'Timer',
  figure: 'Exercise figure',
  login: 'Login / loading',
  workout: 'A workout',
  idea: 'Idea',
} as const;
export type FeedbackCategory = keyof typeof CATEGORIES;

export const NOTE_MAX = 240;
export const APP_TEXT_MAX = 280;
export const DEVICE_MAX = 120;

/** Shown under every feedback box. */
export const ONE_WAY_NOTICE = 'One-way note to Mr Loke for workout and app tweaks. Not checked live, and nobody replies here. If you are hurt or need help, tell a parent or contact school.';

export interface NewFeedback {
  kind: 'workout' | 'app';
  /** The card they were linked to, when known. */
  athleteId?: string;
  /** Workout feedback: the card code (e.g. H1) and workout id. */
  card?: string;
  workout?: string;
  feel?: Feel;
  hurt?: boolean;
  note?: string;
  /** App feedback. */
  category?: FeedbackCategory;
  works?: string;
  broken?: string;
  wish?: string;
  appVersion: string;
  device: string;
}

export interface Feedback extends NewFeedback {
  id: string;
  uid: string;
  email?: string;
  name?: string;
  at?: string;
}

const tidy = (s: string | undefined, max: number) => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  return t || undefined;
};

/** Tidies a feedback item for sending (trims, caps lengths, drops empty fields). Returns null if it says nothing. */
export function prepareFeedback(f: NewFeedback): NewFeedback | null {
  const out: NewFeedback = { kind: f.kind, appVersion: f.appVersion.slice(0, 40), device: f.device.slice(0, DEVICE_MAX) };
  if (f.athleteId) out.athleteId = f.athleteId.slice(0, 64);
  if (f.kind === 'workout') {
    if (f.card) out.card = f.card.slice(0, 4);
    if (f.workout) out.workout = f.workout.slice(0, 64);
    if (f.feel && f.feel in FEELS) out.feel = f.feel;
    if (f.hurt != null) out.hurt = f.hurt;
    const note = tidy(f.note, NOTE_MAX);
    if (note) out.note = note;
    return out.feel || out.note ? out : null;
  }
  if (f.category && f.category in CATEGORIES) out.category = f.category;
  for (const k of ['works', 'broken', 'wish'] as const) {
    const v = tidy(f[k], APP_TEXT_MAX);
    if (v) out[k] = v;
  }
  return out.works || out.broken || out.wish || out.category ? out : null;
}

/** Browser, system and screen size only, e.g. "iOS Safari / 390x844". No identifiers, no location. */
export function deviceSummary(ua: string, width: number, height: number): string {
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const browser = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${os} ${browser} / ${Math.round(width)}x${Math.round(height)}`;
}

export interface WorkoutFeelRow {
  workout: string;
  card?: string;
  counts: Record<Feel, number>;
  total: number;
  notes: number;
}

/** For the coach: how each workout felt, most answers first. */
export function feelByWorkout(items: Feedback[]): WorkoutFeelRow[] {
  const rows = new Map<string, WorkoutFeelRow>();
  for (const f of items) {
    if (f.kind !== 'workout') continue;
    const key = f.workout ?? f.card ?? 'unknown';
    const row = rows.get(key) ?? { workout: key, card: f.card, counts: { too_easy: 0, just_right: 0, tough: 0, too_hard: 0, not_finished: 0 }, total: 0, notes: 0 };
    if (f.feel) {
      row.counts[f.feel]++;
      row.total++;
    }
    if (f.note) row.notes++;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.total - a.total || a.workout.localeCompare(b.workout));
}
