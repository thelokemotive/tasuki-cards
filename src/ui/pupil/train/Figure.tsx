// Offline exercise loops: a runner drawn from joint angles, moving between two poses at the exercise's own
// tempo. No video, no network, no third party: the primary demonstration on every screen (YouTube is a
// click-to-load extra). Limbs keep their length because poses are angles, not points.
import { useEffect, useRef, useState } from 'react';

/** Angles in degrees. Limbs: 0 = straight down, 90 = forward, -90 = back, 180 = up. Torso: 0 = up, 90 = forward. */
export interface Pose {
  torso: number;
  head?: number;
  thigh: number;
  shin: number;
  foot: number;
  thigh2?: number;
  shin2?: number;
  foot2?: number;
  arm: number;
  fore: number;
  arm2?: number;
  fore2?: number;
  /** A fixed hip position (seated, on a bench). Otherwise the lowest point rests on `on` (default the floor). */
  hip?: [number, number];
  /** Horizontal position of the hip when it is not fixed. */
  at?: number;
  /** The surface the lowest point rests on (a box top), when not the floor. */
  on?: number;
  /** Air under the lowest point (a hop). */
  lift?: number;
}

export interface Loop {
  a: Pose;
  b: Pose;
  /** Seconds: to B, hold at B, back to A (hold at A is the last). */
  tempo: [number, number, number, number];
  load?: boolean;
  prop?: { x: number; y: number; w: number; h: number }[];
  /** A sloped belt under the runner (treadmill). */
  belt?: boolean;
}

const L = { torso: 24, neck: 4, head: 5, thigh: 18, shin: 17, foot: 7, arm: 11, fore: 11 };
const FLOOR = 94;

const stand: Pose = { torso: 0, thigh: 0, shin: 0, foot: 90, thigh2: 0, shin2: 0, foot2: 90, arm: 5, fore: 10, arm2: -5, fore2: 0 };
const goblet = { arm: 15, fore: 165, arm2: 15, fore2: 165 };

export const LOOPS: Record<string, Loop> = {
  squat: { a: { ...stand, ...goblet }, b: { ...stand, ...goblet, torso: 35, thigh: 80, shin: -28, thigh2: 80, shin2: -28, arm: 40, fore: 185, arm2: 40, fore2: 185 }, tempo: [3, 0.3, 1, 0.8], load: true },
  'split-squat': {
    a: { ...stand, thigh: 15, shin: -5, thigh2: -35, shin2: -75, foot2: 180, arm: 0, fore: 0, arm2: 0, fore2: 0, at: 58 },
    b: { ...stand, thigh: 75, shin: -5, thigh2: -15, shin2: -95, foot2: 180, arm: 0, fore: 0, arm2: 0, fore2: 0, at: 60 },
    tempo: [3, 0.5, 1, 0.8],
    load: true,
    prop: [{ x: 18, y: 76, w: 22, h: 18 }],
  },
  'step-up': {
    a: { ...stand, thigh: 75, shin: -10, thigh2: -15, shin2: 0, at: 50, arm: 20, fore: 30, arm2: -25, fore2: -10 },
    b: { ...stand, thigh: 0, shin: 0, thigh2: 85, shin2: 0, at: 68, on: 76, arm: -25, fore: -10, arm2: 25, fore2: 40 },
    tempo: [1, 0.4, 1.6, 0.6],
    prop: [{ x: 58, y: 76, w: 34, h: 18 }],
  },
  'step-down': {
    a: { ...stand, thigh: 0, shin: 0, thigh2: 25, shin2: 5, foot2: 80, hip: [36, 41], arm: 40, fore: 70, arm2: 40, fore2: 70 },
    b: { ...stand, torso: 20, thigh: 55, shin: -25, thigh2: 40, shin2: 15, foot2: 80, hip: [32, 50], arm: 60, fore: 85, arm2: 60, fore2: 85 },
    tempo: [3, 0.3, 1, 0.8],
    prop: [{ x: 18, y: 76, w: 28, h: 18 }],
  },
  'leg-extension': {
    a: { ...stand, torso: -10, thigh: 90, shin: 0, thigh2: 90, shin2: 0, arm: 10, fore: 60, arm2: 10, fore2: 60, hip: [46, 59] },
    b: { ...stand, torso: -10, thigh: 90, shin: 88, thigh2: 90, shin2: 88, arm: 10, fore: 60, arm2: 10, fore2: 60, hip: [46, 59] },
    tempo: [1, 1, 3, 0.6],
    prop: [{ x: 32, y: 62, w: 30, h: 5 }, { x: 34, y: 36, w: 4, h: 28 }, { x: 44, y: 67, w: 5, h: 27 }],
  },
  rdl: { a: { ...stand, arm: 0, fore: 0, arm2: 0, fore2: 0 }, b: { ...stand, torso: 78, thigh: 12, shin: -8, thigh2: 12, shin2: -8, arm: 0, fore: 0, arm2: 0, fore2: 0 }, tempo: [2.5, 0.3, 1.2, 0.8], load: true },
  'leg-curl': {
    a: { ...stand, torso: 92, thigh: -90, shin: -90, foot: 0, thigh2: -90, shin2: -90, foot2: 0, arm: 0, fore: 30, arm2: 0, fore2: 30, hip: [44, 58] },
    b: { ...stand, torso: 92, thigh: -90, shin: -190, foot: -100, thigh2: -90, shin2: -190, foot2: -100, arm: 0, fore: 30, arm2: 0, fore2: 30, hip: [44, 58] },
    tempo: [1, 1, 3, 0.6],
    prop: [{ x: 20, y: 61, w: 64, h: 5 }, { x: 48, y: 66, w: 5, h: 28 }],
  },
  nordic: {
    a: { ...stand, torso: 0, thigh: 0, shin: -90, foot: -90, thigh2: 0, shin2: -90, foot2: -90, arm: 60, fore: 80, arm2: 60, fore2: 80, at: 56 },
    b: { ...stand, torso: 45, thigh: -45, shin: -90, foot: -90, thigh2: -45, shin2: -90, foot2: -90, arm: 80, fore: 90, arm2: 80, fore2: 90, at: 69 },
    tempo: [4, 0.2, 1.5, 1],
  },
  'calf-straight': {
    a: { ...stand, foot: 115, foot2: 115, arm: 60, fore: 90, arm2: 0, fore2: 0, hip: [50, 52] },
    b: { ...stand, foot: 55, foot2: 55, arm: 60, fore: 90, arm2: 0, fore2: 0, hip: [50, 45] },
    tempo: [3, 1, 3, 0.4],
    prop: [{ x: 53, y: 84, w: 18, h: 10 }, { x: 72, y: 14, w: 4, h: 80 }],
  },
  'calf-bent': {
    a: { ...stand, thigh: 30, shin: -15, thigh2: 30, shin2: -15, foot: 115, foot2: 115, arm: 60, fore: 90, arm2: 0, fore2: 0, hip: [46, 55] },
    b: { ...stand, thigh: 30, shin: -15, thigh2: 30, shin2: -15, foot: 55, foot2: 55, arm: 60, fore: 90, arm2: 0, fore2: 0, hip: [46, 48] },
    tempo: [3, 1, 3, 0.4],
    prop: [{ x: 53, y: 84, w: 18, h: 10 }, { x: 72, y: 14, w: 4, h: 80 }],
  },
  pogo: { a: { ...stand, thigh: 8, shin: -6, thigh2: 8, shin2: -6, foot: 80, foot2: 80, arm: 15, fore: 60, arm2: -10, fore2: 40 }, b: { ...stand, foot: 45, foot2: 45, arm: 10, fore: 50, arm2: -15, fore2: 35, lift: 8 }, tempo: [0.14, 0.05, 0.14, 0.17] },
  'snap-down': {
    a: { ...stand, foot: 50, foot2: 50, arm: 175, fore: 180, arm2: 175, fore2: 180, lift: 0 },
    b: { ...stand, torso: 40, thigh: 65, shin: -25, thigh2: 65, shin2: -25, arm: -40, fore: -20, arm2: -40, fore2: -20 },
    tempo: [0.3, 1.5, 0.8, 0.6],
  },
  skater: {
    a: { ...stand, torso: 30, thigh: 45, shin: -20, thigh2: -40, shin2: -70, foot2: 150, arm: -40, fore: -30, arm2: 50, fore2: 70 },
    b: { ...stand, torso: 10, thigh: 20, shin: -40, thigh2: 50, shin2: -30, arm: 40, fore: 70, arm2: -40, fore2: -30, lift: 10 },
    tempo: [0.4, 0.2, 0.4, 1.2],
  },
  'side-plank': {
    a: { ...stand, torso: 104, thigh: -76, shin: -76, foot: 10, thigh2: -76, shin2: -76, foot2: 10, arm: 0, fore: 90, arm2: 10, fore2: 20 },
    b: { ...stand, torso: 98, thigh: -82, shin: -82, foot: 10, thigh2: -82, shin2: -82, foot2: 10, arm: 0, fore: 90, arm2: 10, fore2: 20 },
    tempo: [2, 1, 2, 1],
  },
  'dead-bug': {
    a: { ...stand, torso: -90, thigh: 180, shin: 90, foot: 180, thigh2: 180, shin2: 90, foot2: 180, arm: 180, fore: 180, arm2: 180, fore2: 180, at: 62 },
    b: { ...stand, torso: -90, thigh: 100, shin: 96, foot: 180, thigh2: 180, shin2: 90, foot2: 180, arm: 180, fore: 180, arm2: -95, fore2: -95, at: 62 },
    tempo: [2, 0.5, 2, 0.8],
  },
  'push-up': {
    a: { ...stand, torso: 100, thigh: -80, shin: -80, foot: -10, thigh2: -80, shin2: -80, foot2: -10, arm: 0, fore: 0, arm2: 0, fore2: 0 },
    b: { ...stand, torso: 95, thigh: -85, shin: -85, foot: -10, thigh2: -85, shin2: -85, foot2: -10, arm: -60, fore: 25, arm2: -60, fore2: 25 },
    tempo: [2, 0.3, 1, 0.6],
  },
  row: {
    a: { ...stand, torso: 80, thigh: 10, shin: 0, thigh2: -10, shin2: 0, arm: 0, fore: 0, arm2: 15, fore2: 0 },
    b: { ...stand, torso: 80, thigh: 10, shin: 0, thigh2: -10, shin2: 0, arm: -75, fore: 0, arm2: 15, fore2: 0 },
    tempo: [1, 0.6, 2, 0.6],
    load: true,
    prop: [{ x: 70, y: 70, w: 26, h: 24 }],
  },
  tibialis: {
    a: { ...stand, torso: -12, thigh: 12, shin: 12, thigh2: 12, shin2: 12, foot: 90, foot2: 90, arm: -10, fore: -5, arm2: -10, fore2: -5 },
    b: { ...stand, torso: -12, thigh: 12, shin: 12, thigh2: 12, shin2: 12, foot: 125, foot2: 125, arm: -10, fore: -5, arm2: -10, fore2: -5 },
    tempo: [2, 1, 2, 0.4],
    prop: [{ x: 34, y: 14, w: 4, h: 80 }],
  },
  'wall-sit': {
    a: { ...stand, torso: 0, thigh: 45, shin: -10, thigh2: 45, shin2: -10, arm: 0, fore: 0, arm2: 0, fore2: 0, at: 40 },
    b: { ...stand, torso: 0, thigh: 80, shin: -5, thigh2: 80, shin2: -5, arm: 0, fore: 0, arm2: 0, fore2: 0, at: 40 },
    tempo: [2, 4, 2, 1],
    prop: [{ x: 36, y: 20, w: 4, h: 74 }],
  },
  bridge: {
    a: { ...stand, torso: -95, thigh: 55, shin: -5, foot: 90, thigh2: 55, shin2: -5, foot2: 90, arm: -80, fore: -95, arm2: -80, fore2: -95, at: 58 },
    b: { ...stand, torso: -115, thigh: 100, shin: 10, foot: 90, thigh2: 100, shin2: 10, foot2: 90, arm: -60, fore: -95, arm2: -60, fore2: -95, at: 60 },
    tempo: [1, 2, 2, 0.6],
  },
  treadmill: {
    a: { ...stand, torso: 8, thigh: 35, shin: 5, foot: 100, thigh2: -25, shin2: -60, foot2: 150, arm: -35, fore: 50, arm2: 35, fore2: 120 },
    b: { ...stand, torso: 8, thigh: -25, shin: -60, foot: 150, thigh2: 35, shin2: 5, foot2: 100, arm: 35, fore: 120, arm2: -35, fore2: 50, lift: 3 },
    tempo: [0.33, 0, 0.33, 0],
    belt: true,
  },
  stand: { a: stand, b: { ...stand, arm: 30, fore: 150, arm2: 30, fore2: 150 }, tempo: [4, 1, 5, 1] },
};
LOOPS['plank'] = LOOPS['side-plank'];

type Pt = [number, number];
const down = (p: Pt, deg: number, len: number): Pt => [p[0] + Math.sin((deg * Math.PI) / 180) * len, p[1] + Math.cos((deg * Math.PI) / 180) * len];
const up = (p: Pt, deg: number, len: number): Pt => [p[0] + Math.sin((deg * Math.PI) / 180) * len, p[1] - Math.cos((deg * Math.PI) / 180) * len];

function skeleton(p: Pose) {
  const hip0: Pt = p.hip ?? [p.at ?? 52, 0];
  const build = (hip: Pt) => {
    const sh = up(hip, p.torso, L.torso);
    const neckTop = up(sh, p.head ?? p.torso, L.neck);
    const head = up(neckTop, p.head ?? p.torso, L.head);
    const k1 = down(hip, p.thigh, L.thigh);
    const a1 = down(k1, p.shin, L.shin);
    const t1 = down(a1, p.foot, L.foot);
    const k2 = down(hip, p.thigh2 ?? p.thigh, L.thigh);
    const a2 = down(k2, p.shin2 ?? p.shin, L.shin);
    const t2 = down(a2, p.foot2 ?? p.foot, L.foot);
    const e1 = down(sh, p.arm, L.arm);
    const h1 = down(e1, p.fore, L.fore);
    const e2 = down(sh, p.arm2 ?? p.arm, L.arm);
    const h2 = down(e2, p.fore2 ?? p.fore, L.fore);
    return { hip, sh, head, k1, a1, t1, k2, a2, t2, e1, h1, e2, h2 };
  };
  let s = build(hip0);
  if (!p.hip) {
    const lowest = Math.max(s.hip[1], s.sh[1], s.k1[1], s.k2[1], s.a1[1], s.t1[1], s.a2[1], s.t2[1], s.e1[1], s.e2[1], s.h1[1], s.h2[1], s.head[1] + L.head);
    s = build([hip0[0], hip0[1] + (p.on ?? FLOOR) - lowest - (p.lift ?? 0)]);
  }
  return s;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function blend(a: Pose, b: Pose, t: number): Pose {
  const out = {} as Record<string, unknown>;
  for (const k of Object.keys(a) as (keyof Pose)[]) {
    const x = a[k];
    const y = b[k];
    if (Array.isArray(x) && Array.isArray(y)) out[k] = [mix(x[0], y[0], t), mix(x[1], y[1], t)];
    else if (typeof x === 'number') out[k] = mix(x, (y as number | undefined) ?? x, t);
  }
  if (b.lift != null && a.lift == null) out.lift = mix(0, b.lift, t);
  return out as unknown as Pose;
}

const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;

/** 0–1 progress from A to B at time `sec` through the loop. */
export function phaseAt(tempo: Loop['tempo'], sec: number): number {
  const [toB, holdB, toA, holdA] = tempo;
  const cycle = toB + holdB + toA + holdA || 1;
  const t = ((sec % cycle) + cycle) % cycle;
  if (t < toB) return ease(t / (toB || 1));
  if (t < toB + holdB) return 1;
  if (t < toB + holdB + toA) return 1 - ease((t - toB - holdB) / (toA || 1));
  return 0;
}

export function FigureSvg({ loop, t, label }: { loop: Loop; t: number; label?: string }) {
  const s = skeleton(blend(loop.a, loop.b, t));
  const line = (a: Pt, b: Pt, key: string, cls = '') => <line key={key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={cls} />;
  return (
    <svg className="fig" viewBox="0 0 110 100" role="img" aria-label={label ?? 'Exercise demonstration'}>
      {loop.belt ? <line x1={4} y1={FLOOR + 2} x2={106} y2={FLOOR - 8} className="fig-floor" /> : <line x1={4} y1={FLOOR} x2={106} y2={FLOOR} className="fig-floor" />}
      {loop.prop?.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={1.5} className="fig-prop" />)}
      <g className="fig-far">
        {line(s.hip, s.k2, 'k2')}
        {line(s.k2, s.a2, 'a2')}
        {line(s.a2, s.t2, 't2')}
        {line(s.sh, s.e2, 'e2')}
        {line(s.e2, s.h2, 'h2')}
      </g>
      <g className="fig-near">
        {line(s.hip, s.sh, 'torso')}
        {line(s.hip, s.k1, 'k1')}
        {line(s.k1, s.a1, 'a1')}
        {line(s.a1, s.t1, 't1')}
        {line(s.sh, s.e1, 'e1')}
        {line(s.e1, s.h1, 'h1')}
        <circle cx={s.head[0]} cy={s.head[1]} r={L.head} className="fig-head" />
        {loop.load && <circle cx={s.h1[0]} cy={s.h1[1] + 2} r={3.5} className="fig-load" />}
      </g>
    </svg>
  );
}

/** The loop, animated. `tempo` overrides the exercise's own (3-1-3 from the card). Respects reduced motion. */
export function Figure({ ex, tempo, paused, label }: { ex?: string; tempo?: [number, number, number]; paused?: boolean; label?: string }) {
  const loop = (ex && LOOPS[ex]) || LOOPS.stand;
  const [t, setT] = useState(0);
  const start = useRef(performance.now());
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const tp: Loop['tempo'] = tempo ? [tempo[0], tempo[1], tempo[2], 0.4] : loop.tempo;
  useEffect(() => {
    if (paused || reduce) return;
    let raf = 0;
    const tick = () => {
      setT(phaseAt(tp, (performance.now() - start.current) / 1000));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, reduce, tp[0], tp[1], tp[2], tp[3]]); // eslint-disable-line react-hooks/exhaustive-deps
  return <FigureSvg loop={loop} t={reduce ? 0.5 : t} label={label} />;
}
