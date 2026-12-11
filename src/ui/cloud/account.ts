// Who is signed in on the website (null in the offline single file). Kept free of Firebase imports.
import type { Feedback, NewFeedback } from '../../engine/feedback';
import { createContext, useContext } from 'react';

export const SCHOOL_DOMAIN = 'harrowappi.jp';
/** The school's Microsoft Entra directory (tenant) ID: sign-in goes only to this directory. */
export const SCHOOL_TENANT = '41ec83bc-a7bf-44b7-ad13-22e010566373';
/** The head coach: always allowed in, and the only account that can change the coach list. Mirrored in firestore.rules. */
export const OWNER_EMAIL = 'floke@harrowappi.jp';

/** A treadmill run a pupil has sent for the coach to check (the website's `inbox` collection). */
export interface TreadmillLog {
  id: string;
  /** Who sent it, from the school sign-in (never typed by the pupil). */
  uid: string;
  email?: string;
  name?: string;
  /** The card the pupil chose as theirs. */
  athleteId: string;
  date: string;
  distanceKm: number;
  timeSec: number;
  inclinePct?: number;
  speedKmh?: number;
  effort?: number;
  /** Calories on the console, and whether the incline is the session average worked out from them. */
  kcal?: number;
  inclineFrom?: 'console' | 'kcal';
  /** 'photo': read from a photo of the console; 'typed': no usable photo. */
  read: 'photo' | 'typed';
  /** The pupil changed a number the photo gave. */
  edited?: boolean;
  /** Checks to look at (short, too fast for the display, …). */
  flags?: string[];
  /** JPEG of the console display only. Deleted with the log once the coach has decided. */
  photo?: Uint8Array;
  at?: string;
}

import type { NewTrainLog, TrainAnswer, TrainLog, TrainQuestion } from '../../engine/winterCoach/logs';
import type { CheerKind, CrewPrefs, NudgeKind } from '../../engine/crew';

export type NewTreadmillLog = Omit<TreadmillLog, 'id' | 'uid' | 'email' | 'name' | 'at'>;

export interface TreadmillCloud {
  /** Whether treadmill logging is open (on unless the head coach switches it off; everyone at school can read it). */
  isOpen(): Promise<boolean>;
  /** Head coach only. */
  setOpen(on: boolean): Promise<void>;
  /** Pupils: send a log to the coach. */
  submit(log: NewTreadmillLog): Promise<void>;
  /** Pupils: their own logs still waiting for the coach. */
  mine(): Promise<TreadmillLog[]>;
  /** Coaches: every waiting log, live. */
  watchInbox(cb: (logs: TreadmillLog[]) => void): () => void;
  /** Coaches (approved or turned down) and pupils (withdrawn). */
  remove(id: string): Promise<void>;
}

/** Winter Coach training logs (the website's `trainlog` collection). */
/** The coach's voice note: a minute of audio kept in one document (no paid storage needed). */
export interface Dispatch {
  audio: Uint8Array;
  mime: string;
  sec: number;
  /** ISO time it was recorded. */
  at: string;
  title?: string;
}

/** Firestore keeps a document under 1 MiB; a 75-second note at 48 kbit/s is about 450 KB. */
export const DISPATCH_MAX_BYTES = 700_000;

/** Pupil feedback, one way (see src/engine/feedback.ts): pupils send, only coaches read and delete. */
export interface FeedbackCloud {
  submit(f: NewFeedback): Promise<void>;
  /** Coaches: every item, live. */
  watchAll(cb: (items: Feedback[]) => void): () => void;
  remove(id: string): Promise<void>;
}

export interface TrainCloud {
  /** Pupils log their own; gym staff log for anyone (firestore.rules checks which). */
  submit(logs: NewTrainLog[]): Promise<void>;
  /** The sender's own logs still waiting (with any query from the coach). */
  mine(): Promise<TrainLog[]>;
  /** Coaches: every waiting log, live. */
  watchAll(cb: (logs: TrainLog[]) => void): () => void;
  /** Coaches: ask for evidence (a preset question; no free text between adults and pupils). */
  query(id: string, q: TrainQuestion): Promise<void>;
  /** The sender: answer a query with a preset tap. */
  answer(id: string, a: TrainAnswer): Promise<void>;
  /** Coaches (saved or turned down) and the sender (withdrawn). */
  remove(id: string): Promise<void>;
  /** The coach's weekly voice note (Monday Trail Dispatch), or null. Everyone signed in can play it. */
  dispatch(): Promise<Dispatch | null>;
  /** Coaches: replace this week's voice note. */
  saveDispatch(d: Dispatch): Promise<void>;
  /** Head coach: the gym staff list. Others: null. */
  loadStaff(): Promise<string[] | null>;
  saveStaff(emails: string[]): Promise<void>;
}

/** A phone's reminder subscription (the website's `reminders` collection, one per phone). */
export interface ReminderDevice {
  athleteId: string;
  prefs: { thursday: boolean; saturday: boolean; monday: boolean };
  /** The companion spirit that "sends" the reminder. */
  companion?: string;
}

export interface RemindersCloud {
  /** Whether the head coach has switched reminders on, and the public key phones subscribe with. */
  settings(): Promise<{ open: boolean; key?: string }>;
  /** Head coach only. */
  setSettings(s: { open?: boolean; key?: string }): Promise<void>;
  /** This phone's reminder, if it has one. */
  mine(deviceId: string): Promise<ReminderDevice | null>;
  /** Save (or update) this phone's reminder with its push subscription. */
  save(deviceId: string, device: ReminderDevice, sub: PushSubscriptionJSON): Promise<void>;
  remove(deviceId: string): Promise<void>;
}

/** "This card is mine" (the website's `crewclaim` collection): a coach confirms it before cheers and nudges carry the name. */
export interface CrewClaim {
  uid: string;
  athleteId: string;
  approved: boolean;
  /** From the school sign-in, so the coach can check who asked. */
  name?: string;
  email?: string;
  at?: string;
}
/** A preset cheer on a result (the `cheers` collection; id '<from>_<perfId>'). */
export interface CheerRec {
  id: string;
  from: string;
  to: string;
  perfId: string;
  kind: CheerKind;
  date: string;
  at?: string;
}
/** A preset nudge (the `nudges` collection; id '<from>_<to>_<week>'). */
export interface NudgeRec {
  id: string;
  from: string;
  to: string;
  kind: NudgeKind;
  week: string;
  at?: string;
}

/** Crew (the website only; off until the head coach switches it on). */
export interface CrewCloud {
  /** Whether the head coach has switched Crew on. */
  isOpen(): Promise<boolean>;
  /** Head coach only. */
  setOpen(on: boolean): Promise<void>;
  /** This pupil's crew (who they follow, muted, phone choices), or null before they first save one. */
  mine(): Promise<CrewPrefs | null>;
  save(prefs: CrewPrefs): Promise<void>;
  /** Stop using Crew: deletes the crew document and the link. */
  leave(): Promise<void>;
  /** This pupil's link to a card. */
  claim(): Promise<CrewClaim | null>;
  /** Choose the card that is theirs (drops any confirmation until a coach confirms again). */
  setClaim(athleteId: string): Promise<void>;
  /** Cheers on these runners' results (everyone at school can see cheers). */
  cheersTo(athleteIds: string[]): Promise<CheerRec[]>;
  /** Cheers this card has given. */
  cheersFrom(athleteId: string): Promise<CheerRec[]>;
  cheer(c: Omit<CheerRec, 'id' | 'at'>): Promise<void>;
  uncheer(id: string): Promise<void>;
  /** Nudges to this pupil's confirmed card this week. */
  nudgesTo(athleteId: string, week: string): Promise<NudgeRec[]>;
  /** Nudges this pupil has sent this week. */
  nudgesSent(week: string): Promise<NudgeRec[]>;
  nudge(n: Omit<NudgeRec, 'id' | 'at'>): Promise<void>;
  /** Coaches: links waiting or confirmed, live. */
  watchClaims(cb: (claims: CrewClaim[]) => void): () => void;
  /** Coaches: confirm (or take back) a link. */
  approve(uid: string, ok: boolean): Promise<void>;
  removeClaim(uid: string): Promise<void>;
  /** Coaches: the last weeks of cheers and nudges, to look over. */
  recent(): Promise<{ cheers: CheerRec[]; nudges: NudgeRec[] }>;
  removeCheer(id: string): Promise<void>;
  removeNudge(id: string): Promise<void>;
}

export interface Account {
  email: string;
  isOwner: boolean;
  /** Everyone at school who is not a coach: the view-only copy (cards, boards, their own sheet). */
  viewer: boolean;
  coaches: string[];
  saveCoaches: (emails: string[]) => Promise<void>;
  /** Head coach: whether everyone at school can open the view-only copy. */
  pupilView: boolean;
  setPupilView: (on: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  /** Treadmill logs (the website only). */
  treadmill?: TreadmillCloud;
  /** Phone reminders (the website only; off until the head coach switches them on). */
  reminders?: RemindersCloud;
  /** Winter Coach training logs (the website only). */
  train?: TrainCloud;
  /** One-way pupil feedback (the website only). */
  feedback?: FeedbackCloud;
  /** Crew: following, cheers and nudges (the website only; off until the head coach switches it on). */
  crew?: CrewCloud;
  /** Whether Crew was open when this pupil signed in (shows it in the menu). */
  crewOpen?: boolean;
  /** A member of staff on the gym staff list: may credit gym sessions to any runner (gym desk). */
  gymStaff?: boolean;
  /** A coach previewing the pupil app with the squad's own data (nothing is sent anywhere). */
  preview?: boolean;
}

export const AccountContext = createContext<Account | null>(null);
export const useAccount = (): Account | null => useContext(AccountContext);

/** Tidy a typed list of school emails; returns the ones that are not school addresses as `rejected`. */
export function parseCoachEmails(text: string): { emails: string[]; rejected: string[] } {
  const all = text.toLowerCase().split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  const ok = (e: string) => /^[^@\s]+@harrowappi\.jp$/.test(e);
  return {
    emails: [...new Set(all.filter(ok))].filter((e) => e !== OWNER_EMAIL).sort(),
    rejected: all.filter((e) => !ok(e)),
  };
}
