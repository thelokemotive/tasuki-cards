// Guided Play Mode: the workout card run as a guided session. Big countdowns, the drawn exercise loop at the
// card's tempo, chimes (or the phone's own voice, or silence) that mix with your music, the screen kept awake,
// rests that tell a short story, and a two-tap log at the end. Partner Mode (You-Go-I-Go): two people share one
// phone, each doing their own level's set while the other rests. Nothing here needs the network; progress is
// kept on the phone so a locked screen or a closed tab resumes where it stopped.
import './play.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { exercise, EFFORT, SAFETY, type Level, type Workout } from '../../../engine/winterCoach/library';
import { compileSession, sessionMinutes, type PlayStep } from '../../../engine/winterCoach/session';
import { restBeat, type Chapter } from '../../../engine/winterCoach/story';
import { formatTime } from '../../../engine/format';
import { chime, buzz, soundOn } from '../juice';
import { readLocal, writeLocal } from '../local';
import { Figure } from './Figure';

export type AudioMode = 'chimes' | 'voice' | 'silent';

export interface PlayResult {
  minutes: number;
  partial: boolean;
  partner: boolean;
  /** Stopped with the "it hurts" button. */
  hurt: boolean;
  effort?: number;
}

// ----------------------------------------------------------------------------------------------- sound

/** Voice characters for the spoken cues: the phone's own voice, bent out of shape (pitch, speed, a catchphrase). */
export type VoiceChar = 'coach' | 'troll' | 'chipmunk' | 'robot' | 'announcer';
export const VOICE_CHARS: { key: VoiceChar; label: string }[] = [
  { key: 'coach', label: '🙂 Normal' },
  { key: 'troll', label: '🧌 Mountain troll' },
  { key: 'chipmunk', label: '🐿 Chipmunk' },
  { key: 'robot', label: '🤖 Robo-coach' },
  { key: 'announcer', label: '🎤 Sports announcer' },
];
const CATCH: Record<VoiceChar, string[]> = {
  coach: [''],
  troll: ['Hrrrm.', 'Troll approves.', 'Mountain hungry.', 'Grrr. Good legs.'],
  chipmunk: ['Wheee!', 'Nuts!', 'Zoom zoom!', 'So fast!'],
  robot: ['Beep boop.', 'Calculating legend status.', 'Human performing well.', 'Bzzt.'],
  announcer: ['And the crowd goes wild!', 'Unbelievable scenes!', 'What a performance!', 'History in the making!'],
};
/** The words one character says for a cue (deterministic: the catchphrase follows the step number). */
export function voiceLine(char: VoiceChar, text: string, n: number): string {
  const c = CATCH[char][n % CATCH[char].length];
  return char === 'coach' || n % 2 ? text : char === 'announcer' ? `${text} ${c}` : `${c} ${text}`;
}

let speakOk = true;
let voiceChar: VoiceChar = 'coach';
let spoken = 0;
function say(text: string) {
  try {
    if (!speakOk || typeof speechSynthesis === 'undefined') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(voiceLine(voiceChar, text, spoken++));
    const tune: Record<VoiceChar, [number, number]> = { coach: [1, 1.05], troll: [0.1, 0.8], chipmunk: [2, 1.35], robot: [0.5, 0.95], announcer: [1.2, 1.15] };
    [u.pitch, u.rate] = tune[voiceChar];
    u.lang = 'en-GB';
    speechSynthesis.speak(u);
  } catch {
    speakOk = false;
  }
}

/** Let chimes play over the pupil's own music instead of stopping it (Safari's audio session). */
function ambientAudio() {
  try {
    const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (s) s.type = 'ambient';
  } catch {
    /* not supported */
  }
}

function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return;
    type Sentinel = { release: () => Promise<void> };
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }).wakeLock;
    if (!wl) return;
    let lock: Sentinel | null = null;
    let live = true;
    const get = () => wl.request('screen').then((l) => (live ? (lock = l) : void l.release()), () => undefined);
    void get();
    const vis = () => document.visibilityState === 'visible' && void get();
    document.addEventListener('visibilitychange', vis);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', vis);
      void lock?.release().catch(() => undefined);
    };
  }, [on]);
}

// ------------------------------------------------------------------------------------------ demo modal

function DemoModal({ ex, onClose }: { ex: string; onClose: () => void }) {
  const e = exercise(ex);
  const [load, setLoad] = useState(false);
  const yt = e.video && /youtube/.test(e.video.url) ? e.video : undefined;
  return (
    <div className="pm-modal" role="dialog" aria-modal="true" aria-label={`${e.name}: full demonstration`}>
      <div className="pm-modal-card">
        <div className="row-between">
          <h3 style={{ margin: 0 }}>{e.name}</h3>
          <button className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="pm-modal-fig">
          <Figure ex={ex} label={e.name} />
        </div>
        <ul className="small">
          {e.cues.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {e.faults && <p className="small muted">Watch for: {e.faults.join(' ')}</p>}
        {e.caution && <p className="small tw-caution">{e.caution}</p>}
        {yt &&
          (load ? (
            <div className="pm-video">
              <iframe src={`${yt.url}&autoplay=1`} title={`${e.name} (${yt.publisher})`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            </div>
          ) : (
            <button className="pm-facade" onClick={() => setLoad(true)}>
              <span className="pm-play" aria-hidden="true">
                ▶
              </span>
              <span>
                <strong>Play the video</strong> ({yt.publisher})
                <span className="tiny">Loads YouTube only when you tap. YouTube may show adverts.</span>
              </span>
            </button>
          ))}
        {[e.guide, e.video && !yt ? e.video : undefined].filter(Boolean).map((g) => (
          <a key={g!.url} className="tw-demo small" href={g!.url} target="_blank" rel="noopener noreferrer">
            📄 {g!.publisher}
          </a>
        ))}
        <p className="tiny muted">Not sure? Ask the member of staff on duty to show you.</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- the screen

const SAVE_KEY = (id: string) => `tasuki.play.${id}`;

interface Saved {
  i: number;
  startedAt: number;
  at: number;
  partner?: Level;
  mode: AudioMode;
}

export function TempoBar({ tempo, since }: { tempo: [number, number, number]; since: number }) {
  const [now, setNow] = useState(performance.now());
  useEffect(() => {
    let raf = 0;
    const f = () => {
      setNow(performance.now());
      raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, []);
  const [a, h, b] = tempo;
  const cycle = a + h + b + 0.4;
  const t = ((now - since) / 1000) % cycle;
  const phase = t < a ? 'Up' : t < a + h ? 'Hold' : t < a + h + b ? 'Back' : 'Reset';
  const fill = t < a ? t / a : t < a + h ? 1 : t < a + h + b ? 1 - (t - a - h) / b : 0;
  const count = phase === 'Up' ? Math.ceil(a - t) : phase === 'Hold' ? Math.ceil(a + h - t) : phase === 'Back' ? Math.ceil(a + h + b - t) : '';
  return (
    <div className="pm-tempo" aria-label={`Tempo ${a}-${h}-${b}`}>
      <div className="pm-tempo-bar">
        <div style={{ width: `${fill * 100}%` }} />
      </div>
      <div className="pm-tempo-label">
        <strong>{phase === 'Reset' ? '' : phase}</strong> {count} <span className="muted tiny">tempo {a}-{h}-{b}</span>
      </div>
    </div>
  );
}

const FACES = [
  { v: 2, face: '😌', word: 'Easy' },
  { v: 4, face: '🙂', word: 'Steady' },
  { v: 6, face: '😤', word: 'Working' },
  { v: 8, face: '🥵', word: 'Hard' },
  { v: 10, face: '🤯', word: 'Flat out' },
];

export function PlayMode({ workout, code, level, bodyweight, easy, chapter, parentCheck, onExit, onLog }: { workout: Workout; code: string; level: Level; bodyweight: boolean; easy: boolean; chapter?: Chapter; parentCheck?: boolean; onExit: () => void; onLog: (r: PlayResult) => void }) {
  const saved = useMemo<Saved | null>(() => {
    try {
      const s = JSON.parse(readLocal(SAVE_KEY(workout.id)) ?? 'null') as Saved | null;
      return s && Date.now() - s.at < 3 * 3600 * 1000 && s.i > 0 ? s : null;
    } catch {
      return null;
    }
  }, [workout.id]);
  const [phase, setPhase] = useState<'setup' | 'run' | 'done'>('setup');
  const [mode, setMode] = useState<AudioMode>(() => (readLocal('tasuki.play.mode') as AudioMode | null) ?? (soundOn() ? 'chimes' : 'silent'));
  const [char, setChar] = useState<VoiceChar>(() => (readLocal('tasuki.voiceChar') as VoiceChar | null) ?? 'coach');
  useEffect(() => {
    voiceChar = char;
    writeLocal('tasuki.voiceChar', char);
  }, [char]);
  const [partner, setPartner] = useState<Level | null>(saved?.partner ?? null);
  const [told, setTold] = useState(!parentCheck);
  const steps = useMemo(() => compileSession(workout, { level, bodyweight, easy, ...(partner ? { partner: { level: partner } } : {}) }), [workout, level, bodyweight, easy, partner]);
  const [i, setI] = useState(0);
  const [stepStart, setStepStart] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [extra, setExtra] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [demo, setDemo] = useState<string | null>(null);
  const [result, setResult] = useState<{ partial: boolean; hurt: boolean } | null>(null);
  const [effort, setEffort] = useState<number | null>(null);
  const lastBeep = useRef(-1);
  const step: PlayStep | undefined = steps[i];
  const paused = pausedAt != null || demo != null;
  useWakeLock(phase === 'run');

  useEffect(() => {
    if (phase !== 'run') return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [phase]);

  // Save progress so a locked phone or a closed tab can resume.
  useEffect(() => {
    if (phase === 'run') writeLocal(SAVE_KEY(workout.id), JSON.stringify({ i, startedAt, at: Date.now(), ...(partner ? { partner } : {}), mode } satisfies Saved));
  }, [phase, i, workout.id, startedAt, partner, mode]);

  const announce = (s: PlayStep | undefined) => {
    if (!s) return;
    if (mode !== 'silent') chime(s.phase === 'rest' ? 'tap' : 'step');
    buzz(s.phase === 'rest' ? 20 : [30, 40, 30]);
    if (mode === 'voice') {
      const who = s.who === 'partner' ? 'Partner. ' : s.who === 'you' ? 'You. ' : '';
      if (s.phase === 'rest') say(`Rest${s.seconds ? ` ${s.seconds} seconds` : ''}. Next: ${s.next ?? ''}`);
      else if (s.phase === 'tread') say(`${s.title}. ${s.incline ? `Incline ${s.incline.replace('%', ' percent')}.` : ''} ${s.speed ? `Speed ${s.speed.replace('km/h', 'kilometres an hour')}.` : ''}`);
      else say(`${who}${s.title}${s.side ? `, ${s.side} side` : ''}. ${s.seconds ? `${s.seconds} seconds.` : ''}`);
    }
  };

  const go = (n: number) => {
    lastBeep.current = -1;
    setExtra(0);
    if (n >= steps.length) {
      finish(false, false);
      return;
    }
    setI(Math.max(0, n));
    setStepStart(Date.now());
    announce(steps[Math.max(0, n)]);
  };

  const start = (from = 0) => {
    ambientAudio();
    writeLocal('tasuki.play.mode', mode);
    if (mode !== 'silent') chime('moment');
    const t = Date.now();
    setStartedAt(from && saved ? saved.startedAt : t);
    setPhase('run');
    setI(from);
    setStepStart(t);
    announce(steps[from]);
  };

  const finish = (partial: boolean, hurt: boolean) => {
    try {
      speechSynthesis?.cancel();
    } catch {
      /* none */
    }
    writeLocal(SAVE_KEY(workout.id), null);
    setResult({ partial, hurt });
    setPhase('done');
    if (!partial) {
      chime('big');
      buzz([40, 60, 40, 60, 120]);
    }
  };

  // The clock: everything from timestamps, so a slow phone or a locked screen never drifts.
  const elapsedStep = step ? (((pausedAt ?? now) - stepStart) / 1000) : 0;
  const remaining = step?.seconds != null ? Math.ceil(step.seconds + extra - elapsedStep) : undefined;
  useEffect(() => {
    if (phase !== 'run' || paused || remaining == null) return;
    if (remaining <= 3 && remaining >= 1 && lastBeep.current !== remaining) {
      lastBeep.current = remaining;
      if (mode !== 'silent') chime('tap');
    }
    if (remaining <= 0) go(i + 1);
  }, [remaining, paused, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pogo rhythm: a soft tick on the beat.
  useEffect(() => {
    if (phase !== 'run' || paused || !step?.bpm || mode !== 'chimes') return;
    const t = setInterval(() => chime('tap'), 60000 / step.bpm);
    return () => clearInterval(t);
  }, [phase, paused, step?.bpm, mode, i]);

  const pause = () => {
    if (pausedAt == null) setPausedAt(Date.now());
    else {
      const gap = Date.now() - pausedAt;
      setStepStart((s) => s + gap);
      setStartedAt((s) => s + gap);
      setPausedAt(null);
    }
  };
  // The demo pauses the clock.
  const openDemo = (ex: string) => {
    if (pausedAt == null) setPausedAt(Date.now());
    setDemo(ex);
  };
  const closeDemo = () => {
    setDemo(null);
    pause();
  };

  const totalMin = Math.max(1, Math.round(((pausedAt ?? now) - startedAt) / 60000));

  // ------------------------------------------------------------------------------------------ setup
  if (phase === 'setup') {
    return (
      <div className="pm pm-setup" data-testid="play-setup">
        <div className="row-between">
          <h2 className="tw-title">
            <span className="tw-code">{code}</span> {workout.title}
          </h2>
          <button className="btn btn-sm" onClick={onExit}>
            Back
          </button>
        </div>
        <p className="small" style={{ margin: 0 }}>
          About {sessionMinutes(steps)} min · {EFFORT[level]}
          {easy ? ' · easier version today' : ''}
        </p>
        <p className="pm-safety">Staff present · Safety clip on · Stop if anything hurts sharply</p>
        <details className="small">
          <summary>All the safety rules</summary>
          <ul>
            {SAFETY.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </details>
        <div className="pm-choice" role="radiogroup" aria-label="Sound">
          {(
            [
              ['chimes', '🎵 Chimes', 'over your music'],
              ['voice', '🗣 Voice', 'the phone reads each step'],
              ['silent', '🔇 Silent', 'just the screen'],
            ] as const
          ).map(([m, label, hint]) => (
            <button key={m} role="radio" aria-checked={mode === m} className={`pm-pill${mode === m ? ' on' : ''}`} onClick={() => setMode(m)}>
              {label}
              <span className="tiny">{hint}</span>
            </button>
          ))}
        </div>
        {mode === 'voice' && (
          <div className="pm-choice" role="radiogroup" aria-label="Voice">
            {VOICE_CHARS.map((v) => (
              <button key={v.key} role="radio" aria-checked={char === v.key} className={`pm-pill${char === v.key ? ' on' : ''}`} onClick={() => setChar(v.key)} data-testid={`voice-${v.key}`}>
                {v.label}
              </button>
            ))}
          </div>
        )}
        <div className="pm-choice" role="radiogroup" aria-label="Solo or partner">
          <button role="radio" aria-checked={!partner} className={`pm-pill${!partner ? ' on' : ''}`} onClick={() => setPartner(null)}>
            🏃 Solo
          </button>
          <button role="radio" aria-checked={!!partner} className={`pm-pill${partner ? ' on' : ''}`} onClick={() => setPartner(partner ?? level)} data-testid="partner-mode">
            🤝 Partner (You-Go-I-Go)
            <span className="tiny">you rest while they work</span>
          </button>
        </div>
        {partner && (
          <label className="small">
            Your partner’s level:{' '}
            <select className="select" style={{ width: 'auto' }} value={partner} onChange={(e) => setPartner(Number(e.target.value) as Level)}>
              {[1, 2, 3, 4].map((l) => (
                <option key={l} value={l}>
                  L{l}
                </option>
              ))}
            </select>{' '}
            <span className="muted tiny">Train with someone in your own age group. Each of you logs your own session.</span>
          </label>
        )}
        {parentCheck && (
          <label className="check pm-parent">
            <input type="checkbox" checked={told} onChange={(e) => setTold(e.target.checked)} data-testid="parent-told" /> I have told a parent or carer that I am training now.
          </label>
        )}
        <div className="row">
          {saved && (
            <button className="btn btn-lg" onClick={() => start(Math.min(saved.i, steps.length - 1))} disabled={!told}>
              Resume (step {saved.i + 1})
            </button>
          )}
          <button className="btn btn-accent btn-lg pm-go" onClick={() => start(0)} disabled={!told} data-testid="play-start">
            ▶ Start
          </button>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------------------------------ done
  if (phase === 'done' && result) {
    return (
      <div className="pm pm-done" data-testid="play-done">
        <div className="pm-done-burst" aria-hidden="true">
          {result.partial ? '👍' : '🎉'}
        </div>
        <h2>{result.hurt ? 'Stopped: well done for listening to your body' : result.partial ? 'Good work: every minute counts' : 'Session complete!'}</h2>
        <p className="small">
          {totalMin} min{partner ? ' · partner mode' : ''}. {result.hurt ? 'Rest it, and tell the member of staff. The coach will check in.' : 'Log it to move the squad’s tasuki along the Hakone route.'}
        </p>
        <div className="small">How hard was it?</div>
        <div className="pm-faces" role="radiogroup" aria-label="How hard was it">
          {FACES.map((f) => (
            <button key={f.v} role="radio" aria-checked={effort === f.v} className={`pm-face${effort === f.v ? ' on' : ''}`} onClick={() => setEffort(f.v)}>
              <span aria-hidden="true">{f.face}</span>
              <span className="tiny">{f.word}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <button className="btn" onClick={onExit}>
            Don’t log
          </button>
          <button className="btn btn-accent btn-lg" disabled={effort == null} onClick={() => onLog({ minutes: totalMin, partial: result.partial, partner: !!partner, hurt: result.hurt, effort: effort ?? undefined })} data-testid="play-log">
            Log it
          </button>
        </div>
      </div>
    );
  }

  if (!step) return null;
  // ------------------------------------------------------------------------------------------ run
  const next = steps[i + 1];
  const nextWork = steps.slice(i + 1).find((s) => s.phase !== 'rest');
  const beat = step.phase === 'rest' ? restBeat(i, nextWork?.ex, chapter) : undefined;
  const ring = step.seconds ? Math.max(0, Math.min(1, (remaining ?? 0) / (step.seconds + extra))) : 0;
  const progress = (100 * i) / steps.length;
  return (
    <div className={`pm pm-run pm-${step.phase}${step.who === 'partner' ? ' pm-partner' : ''}`} data-testid="play-run">
      <div className="pm-top">
        <span className="tw-code">{code}</span>
        <span className="small">{step.block}</span>
        <span className="pm-clock small" aria-label="Time so far">
          ⏱ {formatTime(Math.max(0, Math.round(((pausedAt ?? now) - startedAt) / 1000)))}
        </span>
      </div>
      <div className="pm-progress" aria-hidden="true">
        <div style={{ width: `${progress}%` }} />
      </div>

      {step.phase === 'rest' ? (
        <div className="pm-rest">
          <div className="pm-ring" style={{ ['--p' as string]: ring }}>
            <span className="pm-big">{remaining}</span>
            <span className="small">rest</span>
          </div>
          <div className="pm-next">
            <div className="tiny muted">Up next</div>
            <strong>{step.next}</strong>
            {nextWork?.ex && (
              <div className="pm-next-fig">
                <Figure ex={nextWork.ex} paused={paused} label={`Next: ${nextWork.title}`} />
              </div>
            )}
          </div>
          {beat && (
            <div className="pm-beat">
              <strong>{beat.title}</strong>
              <div className="small">{beat.text}</div>
            </div>
          )}
        </div>
      ) : (
        <div className="pm-work">
          {step.who && <div className={`pm-who pm-who-${step.who}`}>{step.who === 'you' ? 'Your turn' : 'Partner’s turn: you rest'}</div>}
          <h2 className="pm-title">
            {step.title}
            {step.side && <span className="pm-side"> · {step.side} side</span>}
          </h2>
          <div className="pm-meta small">
            {step.rounds ? `Round ${step.round} of ${step.rounds}` : step.sets ? `Set ${step.set} of ${step.sets}` : ''}
          </div>
          {step.phase === 'tread' ? (
            <div className="pm-tread">
              {step.incline && (
                <div>
                  <span className="tiny">Incline</span>
                  <strong>{step.incline}</strong>
                </div>
              )}
              {step.speed && (
                <div>
                  <span className="tiny">Speed</span>
                  <strong>{step.speed}</strong>
                </div>
              )}
            </div>
          ) : (
            <div className="pm-rx">{step.detail}</div>
          )}
          <div className="pm-fig">
            <Figure ex={step.ex} tempo={step.tempo} paused={paused} label={step.title} />
          </div>
          {step.tempo && !paused && <TempoBar tempo={step.tempo} since={performance.now() - elapsedStep * 1000} />}
          {step.bpm && <div className="pm-beatdot" style={{ animationDuration: `${60 / step.bpm}s` }} aria-hidden="true" />}
          {remaining != null ? <div className="pm-big pm-count">{remaining}</div> : null}
          {step.ex && step.ex !== 'treadmill' && step.ex !== 'stand' && (
            <button className="linkish small" onClick={() => openDemo(step.ex!)}>
              Need the full demo?
            </button>
          )}
          {step.phase === 'tread' && <p className="tiny muted">Safety clip on, hands off the rails. Change the incline first, then the speed.</p>}
          {next && <div className="tiny muted">Then: {next.phase === 'rest' ? `rest ${next.seconds} s` : next.title}</div>}
        </div>
      )}

      <div className="pm-controls">
        <button className="btn pm-ctl" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous step">
          ◀
        </button>
        <button className="btn pm-ctl" onClick={pause} aria-label={pausedAt != null ? 'Resume' : 'Pause'}>
          {pausedAt != null ? '▶' : '❚❚'}
        </button>
        {step.phase === 'rest' ? (
          <button className="btn pm-ctl" onClick={() => setExtra((x) => x + 20)}>
            +20 s
          </button>
        ) : null}
        <button className={`btn pm-ctl pm-main${step.seconds == null ? ' btn-accent' : ''}`} onClick={() => go(i + 1)} data-testid="play-next">
          {step.seconds == null ? 'Done ✓' : 'Skip ▶'}
        </button>
      </div>
      <div className="row-between pm-stop">
        <button className="btn btn-sm" onClick={() => finish(true, true)}>
          ✋ Stop: something hurts
        </button>
        <button className="btn btn-sm" onClick={() => finish(true, false)}>
          Finish early and log
        </button>
      </div>
      {pausedAt != null && !demo && (
        <div className="pm-paused" onClick={pause}>
          Paused: tap to carry on
        </div>
      )}
      {demo && <DemoModal ex={demo} onClose={closeDemo} />}
    </div>
  );
}
