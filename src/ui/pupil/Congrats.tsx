// The congrats pop-up: when someone in your crew sends you a 🎉, your phone plays a daft cartoon the next time
// you open the app. Five scenes, all drawn here (no images, no network): a runner on a roller-coaster loop who
// goes green and is sick, a fire-breathing monster eating a mountain, a runner riding a rocket past Tokyo Tower,
// a runner overtaking a bullet train, and the yetis' emergency meeting. Reduced motion shows the last frame.
import './congrats.css';
import { useEffect, useMemo, useState } from 'react';
import type { CheerRec } from '../cloud/account';
import type { Derived } from '../../engine/derive';
import { featFor, type FeatAnim } from '../../engine/feats';
import { displayName } from '../../engine/display';
import { chime, buzz } from './juice';

const ANIMS: FeatAnim[] = ['coaster', 'chomp', 'rocket', 'train', 'yeti'];

const Stick = ({ x, y, cls = '' }: { x: number; y: number; cls?: string }) => (
  <g className={`cg-stick ${cls}`} transform={`translate(${x} ${y})`}>
    <circle cx="0" cy="-22" r="6" />
    <path d="M0 -16 L0 0 M0 -12 L-8 -4 M0 -12 L8 -18 M0 0 L-6 12 M0 0 L7 11" />
  </g>
);

export function CongratsScene({ anim }: { anim: FeatAnim }) {
  switch (anim) {
    case 'coaster':
      return (
        <svg viewBox="0 0 300 220" className="cg-svg cg-coaster" role="img" aria-label="A runner on a roller-coaster loop goes round and round, turns green and is sick">
          <path className="cg-track" d="M0 175 H300" />
          <circle className="cg-track" cx="150" cy="105" r="70" />
          <path className="cg-post" d="M80 175 V200 M220 175 V200" />
          <g className="cg-orbit">
            <g transform="translate(150 167)">
              <rect className="cg-cart" x="-16" y="-6" width="32" height="12" rx="4" />
              <Stick x={0} y={-6} cls="cg-rider" />
            </g>
          </g>
          <g className="cg-sick">
            <path className="cg-puke" d="M158 138 q20 6 30 30 q-14 -4 -22 -2 q4 -14 -8 -28z" />
            <circle className="cg-puke" cx="190" cy="176" r="5" />
            <circle className="cg-puke" cx="178" cy="184" r="4" />
            <text x="200" y="120" className="cg-word">BLEURGH!</text>
          </g>
        </svg>
      );
    case 'chomp':
      return (
        <svg viewBox="0 0 300 220" className="cg-svg cg-chomp" role="img" aria-label="A fire-breathing monster munches a whole mountain">
          <g className="cg-mountain">
            <path d="M170 190 L235 70 L300 190 Z" className="cg-rock" />
            <path d="M222 94 L235 70 L248 94 Q235 100 222 94Z" className="cg-snow" />
          </g>
          <g className="cg-monster">
            <ellipse cx="80" cy="150" rx="48" ry="40" className="cg-body" />
            <circle cx="70" cy="128" r="9" className="cg-eye" />
            <circle cx="72" cy="128" r="4" />
            <g className="cg-jaw">
              <path d="M105 140 L150 128 L150 150 Z" className="cg-mouth" />
            </g>
            <path className="cg-flame" d="M150 138 q30 -16 60 -6 q-18 8 -6 14 q-24 0 -54 -8z" />
            <path d="M50 186 l-6 14 M92 188 l4 14" className="cg-leg" />
          </g>
          <text x="20" y="40" className="cg-word">NOM NOM NOM</text>
        </svg>
      );
    case 'rocket':
      return (
        <svg viewBox="0 0 300 220" className="cg-svg cg-rocket" role="img" aria-label="A runner rides a rocket up past Tokyo Tower">
          <path className="cg-tower" d="M210 210 L230 60 L250 210 M216 160 H244 M222 110 H238 M230 60 L230 30" />
          <g className="cg-lift">
            <g transform="translate(110 190)">
              <path className="cg-rocketbody" d="M-14 0 V-50 Q0 -78 14 -50 V0 Z" />
              <path className="cg-fin" d="M-14 -4 L-26 8 L-14 -16 Z M14 -4 L26 8 L14 -16 Z" />
              <path className="cg-flame" d="M-10 2 Q0 34 10 2 Z" />
              <Stick x={0} y={-56} cls="cg-rider" />
            </g>
          </g>
          <circle className="cg-smoke" cx="100" cy="205" r="12" />
          <circle className="cg-smoke s2" cx="122" cy="210" r="10" />
          <text x="18" y="40" className="cg-word">WHEEEE!</text>
        </svg>
      );
    case 'train':
      return (
        <svg viewBox="0 0 300 220" className="cg-svg cg-train" role="img" aria-label="A runner overtakes a bullet train, and the train sweats">
          <path className="cg-rail" d="M0 182 H300" />
          <g className="cg-shink">
            <path className="cg-carriage" d="M40 180 V140 H230 Q290 140 300 180 Z" />
            <path className="cg-stripe" d="M40 166 H292" />
            <rect x="60" y="148" width="18" height="10" rx="2" className="cg-window" />
            <rect x="90" y="148" width="18" height="10" rx="2" className="cg-window" />
            <rect x="120" y="148" width="18" height="10" rx="2" className="cg-window" />
            <path className="cg-sweat" d="M262 132 q6 10 0 14 q-6 -4 0 -14z" />
          </g>
          <g className="cg-runner">
            <Stick x={60} y={128} cls="cg-legs" />
          </g>
          <path className="cg-speed" d="M10 100 H60 M20 112 H70 M5 124 H40" />
          <text x="150" y="60" className="cg-word">SEE YA, TRAIN!</text>
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 300 220" className="cg-svg cg-yeti" role="img" aria-label="The yetis hold an emergency meeting about you, and one faints">
          <rect x="120" y="40" width="70" height="56" className="cg-chart" />
          <text x="133" y="80" className="cg-chartword">?!?!</text>
          <path d="M155 96 V130" className="cg-leg" />
          {[50, 110, 230].map((x, i) => (
            <g key={x} className={`cg-yetibob y${i}`}>
              <ellipse cx={x} cy="165" rx="26" ry="34" className="cg-fur" />
              <circle cx={x - 8} cy="150" r="3" />
              <circle cx={x + 8} cy="150" r="3" />
              <ellipse cx={x} cy="166" rx="7" ry={i === 2 ? 9 : 4} />
            </g>
          ))}
          <text x="200" y="30" className="cg-word">MEETING!</text>
        </svg>
      );
  }
}

export interface CongratsItem {
  id: string;
  from: string;
  line: string;
  anim: FeatAnim;
}

/** Congrats sent to `me` that this phone has not shown yet (newest last). */
export function newCongrats(cheers: CheerRec[], me: string | undefined, derived: Derived, muted: readonly string[], seen: readonly string[]): CongratsItem[] {
  if (!me) return [];
  const mine = derived.athletes.get(me);
  return cheers
    .filter((c) => c.to === me && c.kind === 'congrats' && !muted.includes(c.from) && !seen.includes(c.id) && derived.athletes.has(c.from))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((c) => {
      const feat = mine?.feats?.find((f) => f.id === c.perfId);
      const h = [...c.id].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
      return { id: c.id, from: displayName(derived.athletes.get(c.from)!.athlete).split(' ')[0], line: feat ? featFor(feat) : 'on your run', anim: feat?.anim ?? ANIMS[h % ANIMS.length] };
    });
}

const seenKey = (me: string) => `tasuki.crew.congrats.seen.${me}`;
export function readSeen(me: string | undefined): string[] {
  if (!me) return [];
  try {
    return JSON.parse(localStorage.getItem(seenKey(me)) ?? '[]') as string[];
  } catch {
    return [];
  }
}
function writeSeen(me: string, ids: string[]) {
  try {
    localStorage.setItem(seenKey(me), JSON.stringify(ids.slice(-200)));
  } catch {
    /* private mode: it shows again next time, which is fine */
  }
}

/** Plays new congrats one after another; marks each as seen once it has been shown. */
export function CongratsPopup({ me, cheers, derived, muted }: { me: string | undefined; cheers: CheerRec[]; derived: Derived; muted: readonly string[] }) {
  const [seen, setSeen] = useState(() => readSeen(me));
  useEffect(() => setSeen(readSeen(me)), [me]);
  const queue = useMemo(() => newCongrats(cheers, me, derived, muted, seen), [cheers, me, derived, muted, seen]);
  const item = queue[0];
  useEffect(() => {
    if (!item) return;
    chime('big');
    buzz([60, 40, 60, 40, 180]);
  }, [item]);
  if (!item || !me) return null;
  const done = () => {
    const next = [...seen, item.id];
    writeSeen(me, next);
    setSeen(next);
  };
  return (
    <div className="cg-overlay" role="dialog" aria-modal="true" aria-label={`${item.from} sent you a congrats`} data-testid="congrats-popup">
      <div className="cg-box">
        <CongratsScene key={item.id} anim={item.anim} />
        <h2>🎉 {item.from} sent you a congrats!</h2>
        <p>{item.line[0].toUpperCase() + item.line.slice(1)}.</p>
        <button className="btn btn-primary btn-lg" onClick={done} autoFocus data-testid="congrats-next">
          {queue.length > 1 ? `Next (${queue.length - 1} more) →` : 'Legendary. Close'}
        </button>
      </div>
    </div>
  );
}
