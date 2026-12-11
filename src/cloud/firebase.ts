// The website's only network code: Microsoft sign-in for school accounts and the shared database.
// Loaded only in the website build (see __WEB__); the offline single file never includes it.
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, OAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
  type Firestore,
  type QuerySnapshot,
  Bytes,
} from 'firebase/firestore';
import type { AppMeta, Calendar, DataSnapshot } from '../types';
import { emptySnapshot, type Store, type TableMap, type TableName } from '../store/Store';
import type { Changes } from '../store/changes';
import { changesToPatches, docsToSnapshot, META_DOC, snapshotToDocs } from './codec';
import { SCHOOL_TENANT, type CheerRec, type CrewClaim, type CrewCloud, type NudgeRec, type RemindersCloud, type FeedbackCloud, type TrainCloud, type TreadmillCloud, type TreadmillLog } from '../ui/cloud/account';
import { cheerId, CREW_LIMITS, nudgeId } from '../engine/crew';
import type { TrainLog } from '../engine/winterCoach/logs';
import type { Feedback } from '../engine/feedback';

const SQUAD = 'squad';
const PUBLIC = 'public';
/** Pupils' treadmill logs waiting for a coach (firestore.rules checks every field). */
const INBOX = 'inbox';
/** Winter Coach training logs from pupils and gym staff (firestore.rules checks every field). */
const TRAINLOG = 'trainlog';
/** One-way pupil feedback (firestore.rules checks every field; only coaches read it). */
const FEEDBACK = 'feedback';
/** Pupils' phones that asked for trail reminders (firestore.rules checks every field). */
const REMINDERS = 'reminders';
/** Crew (firestore.rules checks every field): each pupil's follows, their coach-confirmed card, cheers and nudges. */
const CREW = 'crew';
const CLAIMS = 'crewclaim';
const CHEERS = 'cheers';
const NUDGES = 'nudges';
/** Firestore documents hold at most 1 MiB; the compressed copy is split into parts below that. */
const PART_BYTES = 900_000;

async function gzip(s: string): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
async function gunzip(b: Uint8Array): Promise<string> {
  return new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

export interface Access {
  coaches: string[];
  /** Everyone at school can open the view-only copy (default on). */
  pupilView: boolean;
}

export interface Cloud {
  onUser(cb: (user: { email: string } | null) => void): () => void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** The coach list, or null when this account is not allowed in. */
  /** The coach list and whether the pupil view is open, or null when this account is not a coach. */
  loadAccess(): Promise<Access | null>;
  saveAccess(access: Access): Promise<void>;
  /** Coaches: publish the view-only copy (JSON from makePublicPack). */
  publishPublic(json: string): Promise<void>;
  /** Everyone at school: the view-only copy, or null if none has been published yet. */
  loadPublic(): Promise<string | null | 'closed'>;
  treadmill: TreadmillCloud;
  reminders: RemindersCloud;
  train: TrainCloud;
  feedback: FeedbackCloud;
  crew: CrewCloud;
  /** Whether this account is on the gym staff list (it can read the list only if it is on it). */
  isGymStaff(): Promise<boolean>;
  store: Store;
}

const isoAt = (at: unknown) => (at instanceof Timestamp ? { at: at.toDate().toISOString() } : {});
function toCheer(id: string, d: Record<string, unknown>): CheerRec {
  return { id, from: d.from as string, to: d.to as string, perfId: d.perfId as string, kind: d.kind as CheerRec['kind'], date: d.date as string, ...isoAt(d.at) };
}
function toNudge(id: string, d: Record<string, unknown>): NudgeRec {
  return { id, from: d.from as string, to: d.to as string, kind: d.kind as NudgeRec['kind'], week: d.week as string, ...isoAt(d.at) };
}
function toClaim(id: string, d: Record<string, unknown>): CrewClaim {
  return { uid: id, athleteId: d.athleteId as string, approved: d.approved === true, ...(typeof d.name === 'string' ? { name: d.name } : {}), ...(typeof d.email === 'string' ? { email: d.email } : {}), ...isoAt(d.at) };
}
/** Firestore `in` queries take at most 30 values. */
function chunks<T>(xs: T[], n = 30): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

function toTrain(id: string, d: Record<string, unknown>): TrainLog {
  const { at, ...rest } = d;
  return { ...(rest as Omit<TrainLog, 'id' | 'at'>), id, ...(at instanceof Timestamp ? { at: at.toDate().toISOString() } : {}) };
}

function toLog(id: string, d: Record<string, unknown>): TreadmillLog {
  const { photo, at, ...rest } = d;
  return {
    ...(rest as Omit<TreadmillLog, 'id' | 'photo' | 'at'>),
    id,
    ...(photo instanceof Bytes ? { photo: photo.toUint8Array() } : {}),
    ...(at instanceof Timestamp ? { at: at.toDate().toISOString() } : {}),
  };
}

async function loadConfig(): Promise<FirebaseOptions> {
  // Firebase Hosting serves the project's own web configuration here, so none is kept in the code.
  const env = import.meta.env.VITE_FIREBASE_CONFIG as string | undefined;
  if (env) return JSON.parse(env) as FirebaseOptions;
  const res = await fetch('/__/firebase/init.json');
  if (!res.ok) throw new Error('This page is not being served by Firebase Hosting yet.');
  return (await res.json()) as FirebaseOptions;
}

class FirestoreStore implements Store {
  readonly kind = 'cloud';
  constructor(private db: Firestore) {}

  private read(snap: QuerySnapshot): DataSnapshot {
    return docsToSnapshot(new Map(snap.docs.map((d) => [d.id, d.data()])));
  }
  async loadAll(): Promise<DataSnapshot> {
    return this.read(await getDocs(collection(this.db, SQUAD)));
  }
  subscribe(onChange: (s: DataSnapshot) => void): () => void {
    return onSnapshot(collection(this.db, SQUAD), (snap) => onChange(this.read(snap)), () => undefined);
  }
  async persist(ch: Changes): Promise<void> {
    const { rows, meta } = changesToPatches(ch);
    const batch = writeBatch(this.db);
    for (const [id, patch] of rows) {
      const fields = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === null ? deleteField() : v]));
      batch.set(doc(this.db, SQUAD, id), { rows: fields }, { merge: true });
    }
    if (meta) batch.set(doc(this.db, SQUAD, META_DOC), meta, { merge: true });
    await batch.commit();
  }
  put<K extends TableName>(table: K, rows: TableMap[K][]): Promise<void> {
    return this.persist({ put: { [table]: rows } } as Changes);
  }
  remove<K extends TableName>(table: K, keys: (string | number)[]): Promise<void> {
    return this.persist({ remove: { [table]: keys } } as Changes);
  }
  saveCalendar(calendar: Calendar): Promise<void> {
    return this.persist({ calendar });
  }
  saveMeta(meta: AppMeta): Promise<void> {
    return this.persist({ meta });
  }
  async replaceAll(s: DataSnapshot): Promise<void> {
    const { rows, meta } = snapshotToDocs(s);
    const batch = writeBatch(this.db);
    for (const [id, r] of rows) batch.set(doc(this.db, SQUAD, id), { rows: r });
    batch.set(doc(this.db, SQUAD, META_DOC), meta);
    await batch.commit();
  }
  clearAll(): Promise<void> {
    return this.replaceAll(emptySnapshot());
  }
}

export async function connect(): Promise<Cloud> {
  const app = initializeApp(await loadConfig());
  const auth = getAuth(app);
  // The local cache keeps the app usable with no signal on the hill; changes sync when back online.
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  // School accounts are Microsoft 365 accounts. `tenant` sends people straight to the school's sign-in page.
  const provider = new OAuthProvider('microsoft.com');
  provider.setCustomParameters({ tenant: SCHOOL_TENANT, prompt: 'select_account' });
  const access = doc(db, 'access', 'main');
  return {
    onUser: (cb) => onAuthStateChanged(auth, (u: User | null) => {
        if (!u) return cb(null);
        // Some school accounts (often pupils') carry no email on the sign-in itself, only on the Microsoft profile.
        const email = u.email ?? u.providerData.find((p) => p.email)?.email ?? '';
        cb({ email: email.toLowerCase() || u.displayName || 'school account' });
      }),
    async signIn() {
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        const code = (e as { code?: string }).code ?? '';
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, provider);
        else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') throw e;
      }
    },
    signOut: () => signOut(auth),
    async loadAccess() {
      try {
        const d = (await getDoc(access)).data();
        return { coaches: ((d?.coaches as string[] | undefined) ?? []).slice().sort(), pupilView: d?.pupilView !== false };
      } catch (e) {
        if ((e as { code?: string }).code === 'permission-denied') return null;
        throw e;
      }
    },
    saveAccess: (a) => setDoc(access, { coaches: a.coaches, pupilView: a.pupilView }),
    async publishPublic(json) {
      const data = await gzip(json);
      const parts = Math.max(1, Math.ceil(data.length / PART_BYTES));
      const batch = writeBatch(db);
      for (let i = 0; i < parts; i++) batch.set(doc(db, PUBLIC, `pack-${i}`), { data: Bytes.fromUint8Array(data.subarray(i * PART_BYTES, (i + 1) * PART_BYTES)) });
      batch.set(doc(db, PUBLIC, 'pack'), { parts, bytes: data.length, at: new Date().toISOString() });
      await batch.commit();
    },
    async loadPublic() {
      let head;
      try {
        head = await getDoc(doc(db, PUBLIC, 'pack'));
      } catch (e) {
        if ((e as { code?: string }).code === 'permission-denied') return 'closed';
        throw e;
      }
      const parts = head.data()?.parts as number | undefined;
      if (!parts) return null;
      const chunks = await Promise.all(Array.from({ length: parts }, (_, i) => getDoc(doc(db, PUBLIC, `pack-${i}`))));
      const bytes = chunks.map((c) => (c.data()?.data as Bytes).toUint8Array());
      const all = new Uint8Array(bytes.reduce((n, b) => n + b.length, 0));
      let at = 0;
      for (const b of bytes) {
        all.set(b, at);
        at += b.length;
      }
      return gunzip(all);
    },
    treadmill: {
      async isOpen() {
        try {
          return (await getDoc(doc(db, PUBLIC, 'settings'))).data()?.treadmillLogs !== false;
        } catch {
          return false;
        }
      },
      setOpen: (on) => setDoc(doc(db, PUBLIC, 'settings'), { treadmillLogs: on }, { merge: true }),
      async submit(log) {
        const u = auth.currentUser;
        if (!u) throw new Error('not signed in');
        // Who sent it comes from the sign-in itself; the rules accept only these exact values.
        const claims = (await u.getIdTokenResult()).claims;
        const id = `${u.uid}_${Date.now()}`;
        const data: Record<string, unknown> = { ...log, uid: u.uid, at: serverTimestamp() };
        if (typeof claims.email === 'string') data.email = claims.email;
        if (typeof claims.name === 'string') data.name = claims.name;
        if (log.photo) data.photo = Bytes.fromUint8Array(log.photo);
        for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
        await setDoc(doc(db, INBOX, id), data);
      },
      async mine() {
        const u = auth.currentUser;
        if (!u) return [];
        const snap = await getDocs(query(collection(db, INBOX), where('uid', '==', u.uid)));
        return snap.docs.map((d) => toLog(d.id, d.data()));
      },
      watchInbox(cb) {
        return onSnapshot(collection(db, INBOX), (snap) => cb(snap.docs.map((d) => toLog(d.id, d.data()))), () => cb([]));
      },
      remove: (id) => deleteDoc(doc(db, INBOX, id)),
    },
    async isGymStaff() {
      try {
        return (await getDoc(doc(db, 'access', 'staff'))).exists();
      } catch {
        return false;
      }
    },
    feedback: {
      async submit(f) {
        const u = auth.currentUser;
        if (!u) throw new Error('not signed in');
        const claims = (await u.getIdTokenResult()).claims;
        const data: Record<string, unknown> = { ...f, uid: u.uid, at: serverTimestamp() };
        if (typeof claims.email === 'string') data.email = claims.email;
        if (typeof claims.name === 'string') data.name = claims.name;
        for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
        await setDoc(doc(db, FEEDBACK, `${u.uid}_${Date.now()}`), data);
      },
      watchAll(cb) {
        return onSnapshot(
          collection(db, FEEDBACK),
          (snap) =>
            cb(
              snap.docs.map((d) => {
                const { at, ...rest } = d.data();
                return { ...(rest as Omit<Feedback, 'id' | 'at'>), id: d.id, ...(at instanceof Timestamp ? { at: at.toDate().toISOString() } : {}) };
              }),
            ),
          () => cb([]),
        );
      },
      remove: (id) => deleteDoc(doc(db, FEEDBACK, id)),
    },
    train: {
      async submit(logs) {
        const u = auth.currentUser;
        if (!u) throw new Error('not signed in');
        const claims = (await u.getIdTokenResult()).claims;
        const stamp = Date.now();
        const batch = writeBatch(db);
        logs.forEach((log, i) => {
          const data: Record<string, unknown> = { ...log, uid: u.uid, at: serverTimestamp() };
          if (typeof claims.email === 'string') data.email = claims.email;
          if (typeof claims.name === 'string') data.name = claims.name;
          for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
          batch.set(doc(db, TRAINLOG, `${u.uid}_${stamp}${logs.length > 1 ? `_${i}` : ''}`), data);
        });
        await batch.commit();
      },
      async mine() {
        const u = auth.currentUser;
        if (!u) return [];
        const snap = await getDocs(query(collection(db, TRAINLOG), where('uid', '==', u.uid)));
        return snap.docs.map((d) => toTrain(d.id, d.data()));
      },
      watchAll(cb) {
        return onSnapshot(collection(db, TRAINLOG), (snap) => cb(snap.docs.map((d) => toTrain(d.id, d.data()))), () => cb([]));
      },
      query: (id, q) => setDoc(doc(db, TRAINLOG, id), { query: q }, { merge: true }),
      answer: (id, a) => setDoc(doc(db, TRAINLOG, id), { answer: a }, { merge: true }),
      remove: (id) => deleteDoc(doc(db, TRAINLOG, id)),
      async dispatch() {
        try {
          const d = (await getDoc(doc(db, PUBLIC, 'dispatch'))).data();
          if (!d || !(d.audio instanceof Bytes)) return null;
          return { audio: d.audio.toUint8Array(), mime: String(d.mime ?? 'audio/mp4'), sec: Number(d.sec ?? 0), at: String(d.at ?? ''), ...(typeof d.title === 'string' ? { title: d.title } : {}) };
        } catch {
          return null;
        }
      },
      saveDispatch: (x) => setDoc(doc(db, PUBLIC, 'dispatch'), { audio: Bytes.fromUint8Array(x.audio), mime: x.mime, sec: Math.min(120, Math.max(1, Math.round(x.sec))), at: x.at, ...(x.title ? { title: x.title.slice(0, 80) } : {}) }),
      async loadStaff() {
        try {
          const d = (await getDoc(doc(db, 'access', 'staff'))).data();
          return ((d?.staff as string[] | undefined) ?? []).slice().sort();
        } catch {
          return null;
        }
      },
      saveStaff: (emails) => setDoc(doc(db, 'access', 'staff'), { staff: emails }),
    },
    reminders: {
      async settings() {
        try {
          const d = (await getDoc(doc(db, PUBLIC, 'settings'))).data();
          return { open: d?.reminders === true, key: typeof d?.vapidKey === 'string' ? d.vapidKey : undefined };
        } catch {
          return { open: false };
        }
      },
      setSettings: (x) => setDoc(doc(db, PUBLIC, 'settings'), { ...(x.open != null ? { reminders: x.open } : {}), ...(x.key ? { vapidKey: x.key } : {}) }, { merge: true }),
      async mine(deviceId) {
        const u = auth.currentUser;
        if (!u) return null;
        const d = await getDoc(doc(db, REMINDERS, `${u.uid}_${deviceId}`));
        const x = d.data();
        return x ? { athleteId: x.athleteId as string, prefs: x.prefs as { thursday: boolean; saturday: boolean; monday: boolean }, companion: x.companion as string | undefined } : null;
      },
      async save(deviceId, device, sub) {
        const u = auth.currentUser;
        if (!u) throw new Error('not signed in');
        if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error('this phone gave no push address');
        const { thursday, saturday, monday } = device.prefs;
        await setDoc(doc(db, REMINDERS, `${u.uid}_${deviceId}`), {
          uid: u.uid,
          athleteId: device.athleteId,
          prefs: { thursday, saturday, monday },
          ...(device.companion ? { companion: device.companion } : {}),
          endpoint: sub.endpoint,
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
          at: serverTimestamp(),
        });
      },
      remove: async (deviceId) => {
        const u = auth.currentUser;
        if (u) await deleteDoc(doc(db, REMINDERS, `${u.uid}_${deviceId}`));
      },
    },
    crew: {
      async isOpen() {
        try {
          return (await getDoc(doc(db, PUBLIC, 'settings'))).data()?.crew === true;
        } catch {
          return false;
        }
      },
      setOpen: (on) => setDoc(doc(db, PUBLIC, 'settings'), { crew: on }, { merge: true }),
      async mine() {
        const u = auth.currentUser;
        if (!u) return null;
        const d = (await getDoc(doc(db, CREW, u.uid))).data();
        if (!d) return null;
        const list = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
        return { follows: list(d.follows), muted: list(d.muted), news: d.news === true, nudges: d.nudges !== false };
      },
      async save(p) {
        const u = auth.currentUser;
        if (!u) throw new Error('not signed in');
        await setDoc(doc(db, CREW, u.uid), { uid: u.uid, follows: p.follows.slice(0, CREW_LIMITS.follows), muted: p.muted.slice(0, CREW_LIMITS.muted), news: p.news, nudges: p.nudges, at: serverTimestamp() });
      },
      async leave() {
        const u = auth.currentUser;
        if (!u) return;
        await Promise.all([deleteDoc(doc(db, CREW, u.uid)), deleteDoc(doc(db, CLAIMS, u.uid))]);
      },
      async claim() {
        const u = auth.currentUser;
        if (!u) return null;
        const d = await getDoc(doc(db, CLAIMS, u.uid));
        return d.exists() ? toClaim(d.id, d.data()) : null;
      },
      async setClaim(athleteId) {
        const u = auth.currentUser;
        if (!u) throw new Error('not signed in');
        await setDoc(doc(db, CLAIMS, u.uid), { uid: u.uid, athleteId, ...(u.email ? { email: u.email } : {}), ...(u.displayName ? { name: u.displayName } : {}), at: serverTimestamp() });
      },
      async cheersTo(ids) {
        const parts = await Promise.all(chunks([...new Set(ids)]).map((c) => getDocs(query(collection(db, CHEERS), where('to', 'in', c)))));
        return parts.flatMap((s) => s.docs.map((d) => toCheer(d.id, d.data())));
      },
      async cheersFrom(athleteId) {
        const s = await getDocs(query(collection(db, CHEERS), where('from', '==', athleteId)));
        return s.docs.map((d) => toCheer(d.id, d.data()));
      },
      async cheer(c) {
        const u = auth.currentUser;
        if (!u) throw new Error('not signed in');
        await setDoc(doc(db, CHEERS, cheerId(c.from, c.perfId)), { uid: u.uid, from: c.from, to: c.to, perfId: c.perfId, kind: c.kind, date: c.date, at: serverTimestamp() });
      },
      uncheer: (id) => deleteDoc(doc(db, CHEERS, id)),
      async nudgesTo(athleteId, week) {
        const s = await getDocs(query(collection(db, NUDGES), where('to', '==', athleteId)));
        return s.docs.map((d) => toNudge(d.id, d.data())).filter((n) => n.week === week);
      },
      async nudgesSent(week) {
        const u = auth.currentUser;
        if (!u) return [];
        const s = await getDocs(query(collection(db, NUDGES), where('uid', '==', u.uid)));
        return s.docs.map((d) => toNudge(d.id, d.data())).filter((n) => n.week === week);
      },
      async nudge(n) {
        const u = auth.currentUser;
        if (!u) throw new Error('not signed in');
        await setDoc(doc(db, NUDGES, nudgeId(n.from, n.to, n.week)), { uid: u.uid, from: n.from, to: n.to, kind: n.kind, week: n.week, at: serverTimestamp() });
      },
      watchClaims: (cb) =>
        onSnapshot(
          collection(db, CLAIMS),
          (snap) => cb(snap.docs.map((d) => toClaim(d.id, d.data()))),
          () => cb([]),
        ),
      approve: (uid, ok) => setDoc(doc(db, CLAIMS, uid), { approved: ok }, { merge: true }),
      removeClaim: (uid) => deleteDoc(doc(db, CLAIMS, uid)),
      async recent() {
        const since = Timestamp.fromMillis(Date.now() - 28 * 86_400_000);
        const [c, n] = await Promise.all([getDocs(query(collection(db, CHEERS), where('at', '>=', since))), getDocs(query(collection(db, NUDGES), where('at', '>=', since)))]);
        const newest = <T extends { at?: string }>(a: T, b: T) => (b.at ?? '').localeCompare(a.at ?? '');
        return { cheers: c.docs.map((d) => toCheer(d.id, d.data())).sort(newest), nudges: n.docs.map((d) => toNudge(d.id, d.data())).sort(newest) };
      },
      removeCheer: (id) => deleteDoc(doc(db, CHEERS, id)),
      removeNudge: (id) => deleteDoc(doc(db, NUDGES, id)),
    },
    store: new FirestoreStore(db),
  };
}
