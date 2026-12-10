// Crew news on pupils' phones (Dec 2026): who gets a crew notification this time, and what it says. Pure, so it
// is tested here; scripts/reminders/send.ts reads the database, calls this, and sends with the trail reminders.
//
// Monday: a round-up of the week's news from the runners the pupil follows (PBs, stat rises, badges) and how many
// cheers their own results got, for pupils who chose "crew news". Thursday and Saturday: who nudged them this
// week, only while their week is still open, for pupils who allow nudges; otherwise, for pupils who chose crew news,
// the newest Bonkers Feat from their crew since the last slot. Never more than one crew notification
// a slot; a muted runner is never mentioned; the runner a pupil is "linked" to must have been confirmed by a coach
// (crewclaim.approved) before cheers and nudges reach that phone.
import type { ISODate, ISOWeek } from '../types';
import type { PublicData } from './publicPack';
import type { DeviceDoc, Planned } from './reminderPlan';
import { PUSH_HOSTS } from './reminderPlan';
import type { ReminderSlot } from '../engine/reminders';
import { crewFeed, isCheerKind, isNudgeKind, liveFollows, nudgeOf, type CheerKind, type CrewPrefs, type NudgeKind } from '../engine/crew';
import { addDays, daysBetween, isoWeek } from '../engine/dates';
import { displayName } from '../engine/display';
import { trailWeek } from '../engine/trail';

export interface CrewDoc extends CrewPrefs {
  uid: string;
}
export interface ClaimDoc {
  uid: string;
  athleteId: string;
  approved?: boolean;
}
export interface CheerDoc {
  from: string;
  to: string;
  perfId: string;
  kind: CheerKind | string;
  /** Japan date it was sent. */
  date: ISODate;
}
export interface NudgeDoc {
  from: string;
  to: string;
  kind: NudgeKind | string;
  week: ISOWeek;
}

const uidOf = (deviceId: string) => deviceId.slice(0, deviceId.indexOf('_'));

export function planCrew(
  pub: PublicData,
  devices: DeviceDoc[],
  crews: CrewDoc[],
  claims: ClaimDoc[],
  cheers: CheerDoc[],
  nudges: NudgeDoc[],
  today: ISODate,
  slot: ReminderSlot,
): { send: Planned[]; quiet: number } {
  const derived = pub.derived;
  const config = derived.config;
  const holidays = new Set(pub.snapshot.calendar.holidayWeeks);
  const crewByUid = new Map(crews.map((c) => [c.uid, c]));
  const linked = new Map(claims.filter((c) => c.approved === true).map((c) => [c.uid, c.athleteId]));
  const week = isoWeek(today);
  const name = (id: string) => {
    const d = derived.athletes.get(id);
    return d && !d.athlete.hiddenOnline ? displayName(d.athlete).split(' ')[0] : undefined;
  };
  const out = { send: [] as Planned[], quiet: 0 };
  for (const dev of devices) {
    const uid = uidOf(dev.id);
    const crew = crewByUid.get(uid);
    if (!crew || !PUSH_HOSTS.test(dev.endpoint)) continue;
    const me = linked.get(uid);
    const muted = new Set(crew.muted);
    let message: Planned['message'] | undefined;
    if (slot === 'monday' && crew.news) {
      // Last week's news (Monday to Sunday), and the cheers on the pupil's own results.
      const items = crewFeed(derived, liveFollows(crew, derived).filter((id) => !muted.has(id)), today, config, 8).filter((x) => x.date < today);
      const got = me ? cheers.filter((c) => c.to === me && !muted.has(c.from) && isCheerKind(c.kind) && c.date < today && daysBetween(c.date, today) <= 7).length : 0;
      if (items.length || got) {
        const lines = items.slice(0, 3).map((x) => `${x.icon} ${x.text}`);
        const more = items.length > 3 ? ` · and ${items.length - 3} more` : '';
        const cheer = got ? `${lines.length ? ' · ' : ''}🔥 ${got} cheer${got === 1 ? '' : 's'} on your runs` : '';
        message = { title: 'Your crew this week', body: `${lines.join(' · ')}${more}${cheer}`, tag: 'crew', url: './#/crew', badge: false };
      }
    }
    if ((slot === 'thursday' || slot === 'saturday') && crew.nudges && me) {
      const d = derived.athletes.get(me);
      const open = d ? trailWeek(d, config, today, 0, holidays).status === 'open' : false;
      const mine = nudges.filter((n) => n.to === me && n.week === week && !muted.has(n.from) && isNudgeKind(n.kind) && name(n.from));
      if (open && mine.length) {
        const names = [...new Set(mine.map((n) => name(n.from)!))];
        const who = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names[0]}, ${names[1]} and ${names.length - 2} more`;
        const one = mine.length === 1 ? nudgeOf(mine[0].kind as NudgeKind) : undefined;
        message = { title: `${who} nudged you`, body: one ? `${one.emoji} ${one.text}` : '🔥 One run by Sunday keeps your trail going.', tag: 'crew', url: './#/crew', badge: true };
      }
    }
    // Bonkers Feats (Duolingo's "your friend just..."): on Thursday and Saturday, when nobody nudged, the newest feat
    // from the crew since the last slot (Monday–Thursday, then Friday–Saturday), for pupils who chose crew news.
    if (!message && (slot === 'thursday' || slot === 'saturday') && crew.news) {
      const since = addDays(today, slot === 'thursday' ? -3 : -1);
      const feat = crewFeed(derived, liveFollows(crew, derived).filter((id) => !muted.has(id)), today, config, 4).find((x) => x.kind === 'feat' && x.date >= since);
      if (feat) message = { title: `${feat.icon} Crew legend alert`, body: `${feat.text} ${feat.quip ?? ''} Send a 🎉?`.replace(/\s+/g, ' ').trim(), tag: 'crew', url: './#/crew', badge: false };
    }
    if (!message) {
      out.quiet++;
      continue;
    }
    out.send.push({ id: dev.id, endpoint: dev.endpoint, keys: { p256dh: dev.p256dh, auth: dev.auth }, message });
  }
  return out;
}
