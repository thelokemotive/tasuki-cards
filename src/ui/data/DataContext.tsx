// App-wide data: the raw snapshot (from the Store), the derived ratings (pure engine), and commit()
// — the only way pages change data. Every commit autosaves through the Store.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DataSnapshot, ISODate } from '../../types';
import { armCalfMigration, armKilianMigration, armLadderMigration, armS0Migration, currentConfig, DEFAULT_CONFIG, engagementMigration, evidenceMigration, goLiveMigration, progressiveMigration, raceAnchorMigration, whiteMigration, type Config } from '../../engine/config';
import { yearRollover } from '../../engine/display';
import { todayTokyo } from '../../engine/dates';
import { deriveAll, type Derived } from '../../engine/derive';
import { seedCourses } from '../../demo/demoData';
import { gldMigration } from '../../engine/gld';
import { squadView } from '../../engine/squad';
import type { Store } from '../../store/Store';
import { emptySnapshot } from '../../store/Store';
import { openStore } from '../../store/dexieStore';
import { MemoryStore } from '../../store/memoryStore';
import { applyChanges, isEmptyChanges, persistChanges, type Changes } from '../../store/changes';

export interface SaveState {
  pending: number;
  lastSavedAt?: string;
  error?: string;
}

export interface DataApi {
  ready: boolean;
  /** False when IndexedDB was unavailable and data lives only in memory. */
  persistent: boolean;
  storageError?: string;
  store: Store;
  /** The squad: whole-school runners who are not (yet) squad members are left out. What every page shows. */
  snapshot: DataSnapshot;
  /** Everything stored, whole-school runners included: for matching imports and saving. */
  fullSnapshot: DataSnapshot;
  derived: Derived;
  config: Config;
  /** Real today (Asia/Tokyo). */
  today: ISODate;
  /** Date ratings are computed for (default today). */
  asOf: ISODate;
  setAsOf: (d: ISODate | null) => void;
  save: SaveState;
  /** Apply a change set to memory and persist it. Resolves when saved. */
  commit: (changes: Changes) => Promise<void>;
  /** Replace the whole database (import "replace", clear all). */
  replaceAll: (s: DataSnapshot) => Promise<void>;
}

const Ctx = createContext<DataApi | null>(null);

/**
 * First-run seed (the Campus Circuit course and config version 1), plus one-off migrations of stored
 * data (the go-live config version that removes the provisional markers; the evidence rules; the engagement rules;
 * the race rule in the 5K prediction; ARM Season 0; White Season; progressive END and CLB; the ARM Kilian scale;
 * the year rollover).
 */
export function withSeed(s: DataSnapshot, now: string = new Date().toISOString()): { snapshot: DataSnapshot; changes: Changes } {
  const changes: Changes = { put: {} };
  if (s.configs.length === 0) changes.put!.configs = [DEFAULT_CONFIG];
  else {
    const goLive = goLiveMigration(s.configs, now);
    const evidence = evidenceMigration(goLive ? [...s.configs, goLive] : s.configs, now);
    const sofar = [...s.configs, goLive, evidence].filter((c): c is Config => !!c);
    const engagement = engagementMigration(sofar, now);
    const raceAnchor = raceAnchorMigration(engagement ? [...sofar, engagement] : sofar, now);
    const beforeArm = [...sofar, engagement, raceAnchor].filter((c): c is Config => !!c);
    const armS0 = armS0Migration(beforeArm, now);
    const armCalf = armCalfMigration(armS0 ? [...beforeArm, armS0] : beforeArm, now);
    const armLadder = armLadderMigration([...beforeArm, armS0, armCalf].filter((c): c is Config => !!c), now);
    const beforeWhite = [...beforeArm, armS0, armCalf, armLadder].filter((c): c is Config => !!c);
    const white = whiteMigration(beforeWhite, now);
    const beforeDec = [...beforeWhite, white].filter((c): c is Config => !!c);
    const progressive = progressiveMigration(beforeDec, now);
    const armKilian = armKilianMigration(progressive ? [...beforeDec, progressive] : beforeDec, now);
    const added = [goLive, evidence, engagement, raceAnchor, armS0, armCalf, armLadder, white, progressive, armKilian].filter((c): c is Config => !!c);
    if (added.length) changes.put!.configs = added;
  }
  if (s.courses.length === 0) changes.put!.courses = seedCourses();
  // The Green Long Ducker courses, and every Long Ducker race linked to its course (also for later imports).
  const gld = gldMigration(applyChanges(s, changes));
  if (gld.courses.length) changes.put!.courses = [...(changes.put!.courses ?? []), ...gld.courses];
  if (gld.events.length) changes.put!.events = gld.events;
  // September rollover: year groups recorded for an earlier academic year move up to this one.
  const seeded = applyChanges(s, changes);
  const moved = yearRollover(seeded.athletes, todayTokyo(new Date(now)), currentConfig(seeded.configs));
  if (moved.length) changes.put!.athletes = moved;
  return { snapshot: moved.length ? applyChanges(s, changes) : seeded, changes };
}

export function DataProvider({ children, storeOverride, derivedOverride }: { children: ReactNode; storeOverride?: Store; derivedOverride?: Derived }) {
  const [store, setStore] = useState<Store>(() => storeOverride ?? new MemoryStore());
  const [ready, setReady] = useState(false);
  const [persistent, setPersistent] = useState(true);
  const [storageError, setStorageError] = useState<string | undefined>();
  const [snapshot, setSnapshot] = useState<DataSnapshot>(emptySnapshot);
  const snapRef = useRef(snapshot);
  const storeRef = useRef(store);
  const [save, setSave] = useState<SaveState>({ pending: 0 });
  const [asOfOverride, setAsOfOverride] = useState<ISODate | null>(null);
  const [today, setToday] = useState(() => todayTokyo());

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    (async () => {
      let s: Store = storeOverride ?? store;
      if (!storeOverride) {
        const opened = await openStore();
        s = opened.store;
        if (!opened.persistent) {
          setPersistent(false);
          setStorageError(opened.error);
        }
      }
      const loaded = await s.loadAll();
      const { snapshot: seeded, changes } = withSeed(loaded);
      // A shared store acknowledges writes only once online, so the first-run seed is not awaited there.
      if (!isEmptyChanges(changes)) {
        const seeding = persistChanges(s, changes);
        if (s.subscribe) seeding.catch(() => undefined);
        else await seeding;
      }
      if (cancelled) return;
      if (s.subscribe) {
        unsubscribe = s.subscribe((remote) => {
          const next = withSeed(remote).snapshot;
          snapRef.current = next;
          setSnapshot(next);
        });
      }
      storeRef.current = s;
      setStore(s);
      snapRef.current = seeded;
      setSnapshot(seeded);
      setReady(true);
    })().catch((e) => {
      setStorageError(e instanceof Error ? e.message : String(e));
      setPersistent(false);
      setReady(true);
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Roll "today" over at midnight Tokyo time.
  useEffect(() => {
    const t = setInterval(() => setToday(todayTokyo()), 60_000);
    return () => clearInterval(t);
  }, []);

  const commit = useCallback(async (changes: Changes) => {
    if (isEmptyChanges(changes)) return;
    const next = applyChanges(snapRef.current, changes);
    snapRef.current = next;
    setSnapshot(next);
    setSave((v) => ({ ...v, pending: v.pending + 1, error: undefined }));
    try {
      await persistChanges(storeRef.current, changes);
      setSave((v) => ({ pending: v.pending - 1, lastSavedAt: new Date().toISOString() }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setSave((v) => ({ ...v, pending: v.pending - 1, error: msg }));
      throw e;
    }
  }, []);

  const replaceAll = useCallback(async (s: DataSnapshot) => {
    // An imported backup from before go-live is migrated too (replaceAll stores the seeded snapshot).
    const { snapshot: seeded } = withSeed(s);
    snapRef.current = seeded;
    setSnapshot(seeded);
    setSave((v) => ({ ...v, pending: v.pending + 1, error: undefined }));
    try {
      await storeRef.current.replaceAll(seeded);
      setSave((v) => ({ pending: v.pending - 1, lastSavedAt: new Date().toISOString() }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setSave((v) => ({ ...v, pending: v.pending - 1, error: msg }));
      throw e;
    }
  }, []);

  // The view-only website copy arrives with its ratings already worked out by a coach.
  const asOf = derivedOverride?.asOf ?? asOfOverride ?? today;
  const config = useMemo(() => derivedOverride?.config ?? currentConfig(snapshot.configs), [snapshot.configs, derivedOverride]);
  const view = useMemo(() => squadView(snapshot), [snapshot]);
  const derived = useMemo(() => derivedOverride ?? deriveAll(view, asOf, config), [view, asOf, config, derivedOverride]);

  const api: DataApi = {
    ready,
    persistent,
    storageError,
    store,
    snapshot: view,
    fullSnapshot: snapshot,
    derived,
    config,
    today,
    asOf,
    setAsOf: setAsOfOverride,
    save,
    commit,
    replaceAll,
  };
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useData(): DataApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData must be used inside <DataProvider>');
  return v;
}
