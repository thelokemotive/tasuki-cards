// Crew news on phones: the Monday round-up and the Thursday/Saturday nudges. Fictional demo squad only.
import { describe, expect, it } from 'vitest';
import { buildDemoData } from '../demo/demoData';
import { emptySnapshot } from '../store/Store';
import { DEFAULT_CONFIG } from '../engine/config';
import { deriveAll } from '../engine/derive';
import { isoWeek } from '../engine/dates';
import { DEFAULT_CREW_PREFS } from '../engine/crew';
import { makePublicPack, readPublicPack } from './publicPack';
import { planCrew, type CrewDoc } from './crewPlan';
import type { DeviceDoc } from './reminderPlan';

const THU = '2026-11-19';
const MON = '2026-11-23';
const pubOn = (day: string) => {
  const snap = { ...emptySnapshot(), ...buildDemoData(THU), configs: [DEFAULT_CONFIG] };
  return readPublicPack(makePublicPack(snap, deriveAll(snap, day, DEFAULT_CONFIG)));
};
const pub = pubOn(THU);
const all = [...pub.derived.athletes.values()];
const open = all.find((d) => d.streak.weeks.find((w) => w.week === isoWeek(THU))?.state === 'current')!;
const kept = all.find((d) => d.streak.weeks.find((w) => w.week === isoWeek(THU))?.state === 'counted')!;
const dev = (uid: string, athleteId: string): DeviceDoc => ({ id: `${uid}_phone1234567`, athleteId, prefs: { thursday: true, saturday: true, monday: true }, endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: 'k', auth: 'a' });
const crew = (uid: string, over: Partial<CrewDoc> = {}): CrewDoc => ({ ...DEFAULT_CREW_PREFS, uid, ...over });

describe('nudges on Thursday and Saturday', () => {
  const nudge = { from: kept.athlete.id, to: open.athlete.id, kind: 'one-run', week: isoWeek(THU) };
  it('a confirmed runner whose week is open hears who nudged them, in a preset line', () => {
    const plan = planCrew(pub, [dev('u1', open.athlete.id)], [crew('u1')], [{ uid: 'u1', athleteId: open.athlete.id, approved: true }], [], [nudge], THU, 'thursday');
    expect(plan.send).toHaveLength(1);
    expect(plan.send[0].message).toMatchObject({ tag: 'crew', badge: true, body: expect.stringContaining('One run this week keeps your trail going') });
    expect(plan.send[0].message.title).toMatch(/nudged you$/);
  });
  it('nothing until a coach has confirmed the card is theirs', () => {
    expect(planCrew(pub, [dev('u1', open.athlete.id)], [crew('u1')], [{ uid: 'u1', athleteId: open.athlete.id }], [], [nudge], THU, 'thursday').send).toHaveLength(0);
  });
  it('nothing when they switched nudges off, muted the sender, or already ran', () => {
    const claim = [{ uid: 'u1', athleteId: open.athlete.id, approved: true }];
    expect(planCrew(pub, [dev('u1', open.athlete.id)], [crew('u1', { nudges: false })], claim, [], [nudge], THU, 'thursday').send).toHaveLength(0);
    expect(planCrew(pub, [dev('u1', open.athlete.id)], [crew('u1', { muted: [kept.athlete.id] })], claim, [], [nudge], THU, 'thursday').send).toHaveLength(0);
    const keptClaim = [{ uid: 'u1', athleteId: kept.athlete.id, approved: true }];
    expect(planCrew(pub, [dev('u1', kept.athlete.id)], [crew('u1')], keptClaim, [], [{ ...nudge, from: open.athlete.id, to: kept.athlete.id }], THU, 'thursday').send).toHaveLength(0);
  });
  it('last week’s nudges and made-up kinds are ignored', () => {
    const claim = [{ uid: 'u1', athleteId: open.athlete.id, approved: true }];
    expect(planCrew(pub, [dev('u1', open.athlete.id)], [crew('u1')], claim, [], [{ ...nudge, week: '2026-W40' }, { ...nudge, kind: 'free text' }], THU, 'thursday').send).toHaveLength(0);
  });
});

describe('the Monday round-up', () => {
  const pubMon = pubOn(MON);
  const ids = all.map((d) => d.athlete.id);
  it('only for pupils who chose crew news, and only when there is news or cheers', () => {
    const quiet = planCrew(pubMon, [dev('u1', open.athlete.id)], [crew('u1', { news: false, follows: ids })], [], [], [], MON, 'monday');
    expect(quiet.send).toHaveLength(0);
    const cheers = [{ from: kept.athlete.id, to: open.athlete.id, perfId: 'p1', kind: 'fire', date: '2026-11-20' }];
    const claim = [{ uid: 'u1', athleteId: open.athlete.id, approved: true }];
    const plan = planCrew(pubMon, [dev('u1', open.athlete.id)], [crew('u1', { news: true })], claim, cheers, [], MON, 'monday');
    expect(plan.send).toHaveLength(1);
    expect(plan.send[0].message).toMatchObject({ title: 'Your crew this week', tag: 'crew', badge: false, body: expect.stringContaining('1 cheer on your runs') });
  });
  it('a muted runner’s cheers do not count; a phone with no crew document gets nothing', () => {
    const cheers = [{ from: kept.athlete.id, to: open.athlete.id, perfId: 'p1', kind: 'fire', date: '2026-11-20' }];
    const claim = [{ uid: 'u1', athleteId: open.athlete.id, approved: true }];
    expect(planCrew(pubMon, [dev('u1', open.athlete.id)], [crew('u1', { news: true, muted: [kept.athlete.id] })], claim, cheers, [], MON, 'monday').send).toHaveLength(0);
    expect(planCrew(pubMon, [dev('u2', open.athlete.id)], [crew('u1', { news: true })], claim, cheers, [], MON, 'monday').send).toHaveLength(0);
  });
});

describe('Bonkers Feats on Thursday and Saturday', () => {
  const withFeat = (date: string) => {
    const p = pubOn(THU);
    const d = p.derived.athletes.get(kept.athlete.id)!;
    d.feats = [...(d.feats ?? []), { id: `${kept.athlete.id}~c333~2026`, metric: 'climb', at: 333, date, icon: '🗼', text: 'has climbed Tokyo Tower (333 m) since September.', quip: 'Then asked where the lift was.', what: 'Tokyo Tower (333 m)', anim: 'rocket' }];
    return p;
  };
  it('a pupil who chose crew news hears about the newest feat from their crew, with a congrats prompt', () => {
    const plan = planCrew(withFeat(THU), [dev('u1', open.athlete.id)], [crew('u1', { news: true, follows: [kept.athlete.id] })], [], [], [], THU, 'thursday');
    expect(plan.send).toHaveLength(1);
    expect(plan.send[0].message.title).toBe('🗼 Crew legend alert');
    expect(plan.send[0].message.body).toMatch(/^\w+ the .+ has climbed Tokyo Tower \(333 m\) since September\. Then asked where the lift was\. Send a 🎉\?$/);
  });
  it('not without crew news, not for a muted runner, and not twice (Saturday only covers Friday and Saturday)', () => {
    expect(planCrew(withFeat(THU), [dev('u1', open.athlete.id)], [crew('u1', { follows: [kept.athlete.id] })], [], [], [], THU, 'thursday').send).toHaveLength(0);
    expect(planCrew(withFeat(THU), [dev('u1', open.athlete.id)], [crew('u1', { news: true, follows: [kept.athlete.id], muted: [kept.athlete.id] })], [], [], [], THU, 'thursday').send).toHaveLength(0);
    expect(planCrew(withFeat(THU), [dev('u1', open.athlete.id)], [crew('u1', { news: true, follows: [kept.athlete.id] })], [], [], [], '2026-11-21', 'saturday').send).toHaveLength(0);
  });
});
