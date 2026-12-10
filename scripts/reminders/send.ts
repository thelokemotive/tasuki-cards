// Sends trail reminders to pupils' phones (web push). Run on a schedule by .github/workflows/reminders.yml:
// Thursday 17:00, Saturday 08:30 and Monday 07:30, Japan time. What each says is decided by
// src/cloud/reminderPlan.ts and src/engine/reminders.ts (tested with the app).
//
// Needs (GitHub secrets): FIREBASE_SERVICE_ACCOUNT_TASUKI_CARDS (a service account that can read Firestore and
// delete reminder documents) and VAPID_PRIVATE_KEY (made in the app by the head coach). Sends nothing unless
// the head coach has switched reminders on and the pupil view is open.
//
// Crew (when the head coach has switched it on, public/settings.crew): the same phones also get the Monday crew
// round-up (pupils who chose it) and, on Thursday and Saturday, "X nudged you" in place of the trail reminder, so
// a phone never gets two notifications for its week. What they say is decided by src/cloud/crewPlan.ts.
//
// Options (environment): SLOT=thursday|saturday|monday to force a slot; DRY_RUN=1 to plan without sending;
// FROM_FILE=path.json to plan from a saved copy ({ pack, devices, pending, settings }) instead of Firestore.
// Logs counts only, never names.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import webpush from 'web-push';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { readPublicPack } from '../../src/cloud/publicPack';
import { planReminders, type DeviceDoc, type PendingLog } from '../../src/cloud/reminderPlan';
import { planCrew, type CheerDoc, type ClaimDoc, type CrewDoc, type NudgeDoc } from '../../src/cloud/crewPlan';
import { slotForDay, type ReminderSlot } from '../../src/engine/reminders';
import { addDays, isoWeek, todayTokyo } from '../../src/engine/dates';

interface Inputs {
  pack: string;
  devices: DeviceDoc[];
  pending: PendingLog[];
  settings: { reminders?: boolean; vapidKey?: string; pupilView?: boolean; crew?: boolean };
  crew?: { crews: CrewDoc[]; claims: ClaimDoc[]; cheers: CheerDoc[]; nudges: NudgeDoc[] };
}

async function fromFirestore(db: Firestore): Promise<Inputs> {
  const settings = (await db.doc('public/settings').get()).data() ?? {};
  const access = (await db.doc('access/main').get()).data();
  const head = (await db.doc('public/pack').get()).data();
  const parts = Number(head?.parts ?? 0);
  if (!parts) throw new Error('No public copy of the squad has been published yet.');
  const chunks = await Promise.all(Array.from({ length: parts }, (_, i) => db.doc(`public/pack-${i}`).get()));
  const pack = gunzipSync(Buffer.concat(chunks.map((c) => Buffer.from(c.data()!.data as Uint8Array)))).toString('utf8');
  const devices = (await db.collection('reminders').get()).docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DeviceDoc, 'id'>) }));
  const pending = [
    ...(await db.collection('inbox').select('athleteId', 'date').get()).docs.map((d) => d.data() as PendingLog),
    // Winter Coach logs waiting for a coach's device also count as done this week.
    ...(await db.collection('trainlog').select('athleteId', 'date').get()).docs.map((d) => d.data() as PendingLog),
  ];
  const crewOn = settings.crew === true;
  const crew = crewOn
    ? {
        crews: (await db.collection('crew').get()).docs.map((d) => ({ ...(d.data() as Omit<CrewDoc, 'uid'>), uid: d.id })),
        claims: (await db.collection('crewclaim').get()).docs.map((d) => ({ ...(d.data() as Omit<ClaimDoc, 'uid'>), uid: d.id })),
        cheers: (await db.collection('cheers').where('date', '>=', addDays(today, -8)).get()).docs.map((d) => d.data() as CheerDoc),
        nudges: (await db.collection('nudges').where('week', '==', isoWeek(today)).get()).docs.map((d) => d.data() as NudgeDoc),
      }
    : undefined;
  return { pack, devices, pending, settings: { reminders: settings.reminders === true, vapidKey: settings.vapidKey, pupilView: access?.pupilView !== false, crew: crewOn }, crew };
}

const today = todayTokyo();
const slot = (process.env.SLOT as ReminderSlot | undefined) || slotForDay(today);
if (!slot || !['thursday', 'saturday', 'monday'].includes(slot)) {
  console.log(`No reminders on ${today}.`);
  process.exit(0);
}
const dry = process.env.DRY_RUN === '1';

let db: Firestore | undefined;
let inputs: Inputs;
if (process.env.FROM_FILE) {
  inputs = JSON.parse(readFileSync(process.env.FROM_FILE, 'utf8')) as Inputs;
} else {
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!sa) {
    console.log('No service account secret yet: nothing sent.');
    process.exit(0);
  }
  initializeApp({ credential: cert(JSON.parse(sa)) });
  db = getFirestore();
  inputs = await fromFirestore(db);
}

if (!inputs.settings.reminders || !inputs.settings.pupilView) {
  console.log('Reminders are switched off (or the pupil view is closed): nothing sent.');
  process.exit(0);
}
const pub = readPublicPack(inputs.pack);
const plan = planReminders(pub, inputs.devices, inputs.pending, today, slot);
console.log(`${today} ${slot}: ${inputs.devices.length} phones, ${plan.send.length} to send, ${plan.quiet} with nothing to say, ${plan.unknownCard} for cards no longer listed, ${plan.badAddress} with an unknown push service.`);
const c = inputs.settings.crew && inputs.crew;
const crewPlan = c ? planCrew(pub, inputs.devices, c.crews, c.claims, c.cheers, c.nudges, today, slot) : { send: [], quiet: 0 };
if (c) console.log(`Crew: ${crewPlan.send.length} to send.`);
// A nudge says what the trail reminder says, with a friend's name: it goes in place of it.
const nudged = new Set(slot === 'monday' ? [] : crewPlan.send.map((p) => p.id));
const send = [...plan.send.filter((p) => !nudged.has(p.id)), ...crewPlan.send];
if (dry || !send.length) process.exit(0);

const privateKey = process.env.VAPID_PRIVATE_KEY;
const publicKey = inputs.settings.vapidKey;
if (!privateKey || !publicKey) {
  console.log('The reminder keys are not set up (VAPID_PRIVATE_KEY secret and the key in the app): nothing sent.');
  process.exit(0);
}
webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://tasuki-cards.web.app', publicKey, privateKey);

let sent = 0;
let gone = 0;
let failed = 0;
for (const p of send) {
  try {
    await webpush.sendNotification({ endpoint: p.endpoint, keys: p.keys }, JSON.stringify(p.message), { TTL: 6 * 3600, urgency: 'normal', topic: p.message.tag });
    sent++;
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    // 404/410: the phone unsubscribed or the app was removed. Forget it.
    if ((status === 404 || status === 410) && db) {
      await db.doc(`reminders/${p.id}`).delete();
      gone++;
    } else failed++;
  }
}
console.log(`Sent ${sent}, forgot ${gone} phones that had unsubscribed, ${failed} failed.`);
