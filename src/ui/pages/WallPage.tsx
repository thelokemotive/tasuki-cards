// The gym-wall screen (#/wall): a tablet or TV by the treadmills. It shows only what the whole squad has done
// together (the Winter Ekiden kilometres and the story chapter they have opened), a big interval timer for
// whoever is training, a slow tempo bar for calf raises, and the coach's Monday dispatch. No names, no counts
// of anyone's sessions, no frost, nothing individual: it is a wall, and walls are public.
// Space starts or pauses the timer, ← → change the timer, F full screen, Esc leaves.
import './wall.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../data/DataContext';
import { navigate } from '../router';
import { BrandMark } from '../components/BrandMark';
import { SpiritPortrait } from '../art/Spirits';
import { chapterAt, restBeat } from '../../engine/winterCoach/story';
import { DispatchPill } from '../pupil/train/Dispatch';
import { TempoBar } from '../pupil/train/PlayMode';
import { chime, setSound, soundOn } from '../pupil/juice';

interface Preset {
  id: string;
  name: string;
  work: number;
  rest: number;
  rounds: number;
}

export const WALL_PRESETS: Preset[] = [
  { id: 'circuit', name: 'Circuit 40 / 20', work: 40, rest: 20, rounds: 8 },
  { id: 'hills', name: 'Treadmill hills 2 min / 1 min', work: 120, rest: 60, rounds: 6 },
  { id: 'strength', name: 'Strength sets, 90 s rest', work: 45, rest: 90, rounds: 4 },
  { id: 'pogo', name: 'Pogo 20 / 40', work: 20, rest: 40, rounds: 5 },
];

/** Where an interval timer is, from the seconds since it started. Pure, so it never drifts. */
export function intervalAt(p: Preset, sec: number): { round: number; phase: 'work' | 'rest' | 'done'; left: number } {
  const cycle = p.work + p.rest;
  const total = p.rounds * cycle - p.rest;
  if (sec >= total) return { round: p.rounds, phase: 'done', left: 0 };
  const round = Math.floor(sec / cycle) + 1;
  const t = sec - (round - 1) * cycle;
  return t < p.work ? { round, phase: 'work', left: Math.ceil(p.work - t) } : { round, phase: 'rest', left: Math.ceil(cycle - t) };
}

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

export function WallPage() {
  const { derived, config } = useData();
  const now = useNow(250);
  const km = derived.teamKm ?? 0;
  const at = chapterAt(km, config.winter.route);
  const finishKm = Math.max(0, ...config.winter.route.map((s) => s.km));
  const beat = useMemo(() => restBeat(Math.floor(now / 20_000) % 9, undefined, at.chapter), [Math.floor(now / 20_000), at.chapter]); // eslint-disable-line react-hooks/exhaustive-deps

  const [pi, setPi] = useState(0);
  const preset = WALL_PRESETS[pi];
  // Timer: start time and, while paused, the seconds already done.
  const [run, setRun] = useState<{ since: number; done: number; paused: boolean } | null>(null);
  const sec = run ? (run.paused ? run.done : run.done + (now - run.since) / 1000) : 0;
  const st = run ? intervalAt(preset, sec) : null;
  const last = useRef('');
  useEffect(() => {
    if (!st) return;
    const key = `${st.round}-${st.phase}`;
    if (key !== last.current) {
      if (last.current) chime(st.phase === 'done' ? 'big' : st.phase === 'work' ? 'step' : 'tap');
      last.current = key;
    }
  }, [st]);
  const toggle = () =>
    setRun((r) => (!r || intervalAt(preset, r.done).phase === 'done' ? { since: Date.now(), done: 0, paused: false } : r.paused ? { since: Date.now(), done: r.done, paused: false } : { since: 0, done: r.done + (Date.now() - r.since) / 1000, paused: true }));
  const choose = (i: number) => {
    setPi((i + WALL_PRESETS.length) % WALL_PRESETS.length);
    setRun(null);
    last.current = '';
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'ArrowRight') choose(pi + 1);
      else if (e.key === 'ArrowLeft') choose(pi - 1);
      else if (e.key === 'f' || e.key === 'F') void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
      else if (e.key === 'Escape' && !document.fullscreenElement) navigate('/');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // Keep the screen awake while the wall is up.
  useEffect(() => {
    let lock: { release(): Promise<void> } | undefined;
    const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } };
    nav.wakeLock?.request('screen').then((l) => (lock = l), () => undefined);
    return () => void lock?.release();
  }, []);
  const [sound, setS] = useState(soundOn());
  const clock = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="wall" data-testid="wall">
      <header className="wall-top">
        <BrandMark size={36} />
        <span>Tasuki Cards · gym wall</span>
        <span className="wall-clock">{clock}</span>
      </header>
      <section className="wall-squad" aria-label="The squad's Winter Ekiden">
        <div className="wall-km">
          <strong>{km.toFixed(1)}</strong> km
          <span className="wall-sub">the whole squad, together, of {finishKm.toFixed(1)}</span>
        </div>
        <div className="wall-route" aria-hidden="true">
          <div style={{ width: `${Math.min(100, (km / Math.max(1, finishKm)) * 100)}%` }} />
        </div>
        <div className="wall-chapter">
          <SpiritPortrait id={at.chapter.spirit} size={84} />
          <div>
            <div className="wall-leg">
              Leg {at.chapter.leg}: {at.chapter.from} → {at.chapter.to} · {at.kmIntoLeg} of {at.legKm} km
            </div>
            <h2>{at.chapter.title}</h2>
            <p>{at.chapter.text}</p>
          </div>
        </div>
      </section>
      <section className={`wall-timer wall-${st?.phase ?? 'idle'}`} aria-label="Interval timer">
        <div className="wall-presets">
          {WALL_PRESETS.map((p, i) => (
            <button key={p.id} className={`btn btn-sm${i === pi ? ' btn-primary' : ''}`} onClick={() => choose(i)}>
              {p.name}
            </button>
          ))}
        </div>
        <div className="wall-big" aria-live="off">
          {st ? (st.phase === 'done' ? 'Done' : st.left) : preset.work}
        </div>
        <div className="wall-phase">{st ? (st.phase === 'done' ? 'Well run. Log it on your phone.' : `${st.phase === 'work' ? 'Go' : 'Rest'} · round ${st.round} of ${preset.rounds}`) : `${preset.rounds} rounds · ${preset.work} s on, ${preset.rest} s off`}</div>
        <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
          <button className="btn btn-accent btn-lg" onClick={toggle} data-testid="wall-go">
            {!run || st?.phase === 'done' ? '▶ Start' : run.paused ? '▶ Carry on' : '❚❚ Pause'}
          </button>
          {run && (
            <button className="btn btn-lg" onClick={() => choose(pi)}>
              Reset
            </button>
          )}
          <button
            className="btn btn-lg"
            aria-pressed={sound}
            onClick={() => {
              setSound(!sound);
              setS(!sound);
            }}
          >
            {sound ? '🔔 Sound on' : '🔕 Sound off'}
          </button>
        </div>
      </section>
      <section className="wall-side">
        <div className="wall-card">
          <div className="wall-label">Calf raises: follow the bar</div>
          <TempoBar tempo={[3, 1, 3]} since={0} />
        </div>
        <div className="wall-card">
          <div className="wall-label">{beat.title}</div>
          <p>{beat.text}</p>
        </div>
        <div className="wall-card">
          <div className="wall-label">Log it</div>
          <p>Open Tasuki Cards on your phone → Train. Treadmill: photograph the console before you press Stop, and type the calories: the app works out your whole climb.</p>
        </div>
        <DispatchPill big />
      </section>
      <footer className="wall-foot">Space: start / pause · ← →: timer · F: full screen · Esc: leave</footer>
    </div>
  );
}
