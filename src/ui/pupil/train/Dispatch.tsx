// Monday Trail Dispatch: the coach's own voice, once a week, 45–60 seconds. Recorded on the coach's phone in
// the app and kept in one Firestore document (no paid storage), played by pupils with one tap and by the
// gym-wall screen. One-to-many only: there is no way to send a voice note to one pupil.
import { useEffect, useRef, useState } from 'react';
import { DISPATCH_MAX_BYTES, useAccount, type Dispatch } from '../../cloud/account';
import { useToast } from '../../components/Toast';
import { formatShortDate } from '../../../engine/dates';
import { formatTime } from '../../../engine/format';
import { decodeMono, FX, playFx, renderFx, type Fx } from './voiceLab';

function useDispatch(): [Dispatch | null, () => void] {
  const account = useAccount();
  const [d, setD] = useState<Dispatch | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!account?.train || account.preview) return;
    let live = true;
    account.train.dispatch().then((x) => live && setD(x), () => undefined);
    return () => {
      live = false;
    };
  }, [account, n]);
  return [d, () => setN((x) => x + 1)];
}

function useUrl(d: Dispatch | null): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!d) return setUrl(undefined);
    const u = URL.createObjectURL(new Blob([d.audio as BlobPart], { type: d.mime }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [d]);
  return url;
}

/** The pupil's one-tap player (shows nothing until the coach has recorded one). */
export function DispatchPill({ big }: { big?: boolean }) {
  const [d] = useDispatch();
  const url = useUrl(d);
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [fun, setFun] = useState(false);
  const [fxOn, setFxOn] = useState<Fx | null>(null);
  const stopFx = useRef<() => void>(undefined);
  useEffect(() => () => stopFx.current?.(), []);
  if (!d || !url) return null;
  const silly = async (fx: Fx) => {
    stopFx.current?.();
    ref.current?.pause();
    if (fxOn === fx) return setFxOn(null);
    setFxOn(fx);
    try {
      stopFx.current = await playFx(d.audio, fx, () => setFxOn((x) => (x === fx ? null : x)));
    } catch {
      setFxOn(null);
    }
  };
  return (
    <div className={`dp-pill${big ? ' dp-big' : ''}`}>
      <button
        className="btn btn-primary"
        onClick={() => {
          const a = ref.current;
          if (!a) return;
          if (a.paused) void a.play();
          else a.pause();
        }}
        aria-label={playing ? 'Pause the coach’s dispatch' : 'Play the coach’s dispatch'}
      >
        {playing ? '❚❚' : '▶'}
      </button>
      <div>
        <strong>{d.title || 'Monday Trail Dispatch'}</strong>
        <div className="tiny muted">
          From the coach · {formatTime(d.sec)} · {d.at ? formatShortDate(d.at.slice(0, 10)) : ''}
        </div>
      </div>
      <audio ref={ref} src={url} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
      {!big && (
        <button className="btn btn-sm" onClick={() => setFun(!fun)} aria-expanded={fun} data-testid="dp-fun">
          🤪 Funny voices
        </button>
      )}
      {fun && (
        <div className="dp-fx" role="group" aria-label="Play the dispatch in a funny voice">
          {FX.map((f) => (
            <button key={f.key} className={`btn btn-sm${fxOn === f.key ? ' btn-primary' : ''}`} onClick={() => silly(f.key)}>
              {fxOn === f.key ? '■ ' : ''}
              {f.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const pickMime = () => {
  if (typeof MediaRecorder === 'undefined') return undefined;
  for (const m of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']) if (MediaRecorder.isTypeSupported?.(m)) return m;
  return '';
};

/** The coach's recorder: record (up to 75 s) or pick a file, listen back, publish. */
export function DispatchRecorder({ prompt }: { prompt: string[] }) {
  const account = useAccount();
  const toast = useToast();
  const [current, reload] = useDispatch();
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [secs, setSecs] = useState(0);
  const [draft, setDraft] = useState<Dispatch | null>(null);
  const [title, setTitle] = useState('');
  // Voice Lab: the clip as recorded (effects always start from it), and the effect applied.
  const [original, setOriginal] = useState<Dispatch | null>(null);
  const [fx, setFx] = useState<Fx | null>(null);
  const [cooking, setCooking] = useState(false);
  const draftUrl = useUrl(draft);
  const started = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => {
      const s = (Date.now() - started.current) / 1000;
      setSecs(s);
      if (s >= 75) rec.stop();
    }, 250);
    return () => clearInterval(t);
  }, [rec]);
  if (!account?.train || account.viewer) return null;

  const record = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      const mime = pickMime();
      const r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 48000 });
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(parts, { type: r.mimeType || mime || 'audio/webm' });
        const sec = Math.max(1, Math.round((Date.now() - started.current) / 1000));
        setRec(null);
        setClip({ audio: new Uint8Array(await blob.arrayBuffer()), mime: blob.type.split(';')[0], sec, at: new Date().toISOString() });
      };
      started.current = Date.now();
      setSecs(0);
      r.start(1000);
      setRec(r);
    } catch (e) {
      toast(`The microphone is not available: ${e instanceof Error ? e.message : String(e)}`, 'err');
    }
  };

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    const audio = new Uint8Array(await f.arrayBuffer());
    const sec = await new Promise<number>((res) => {
      const a = new Audio(URL.createObjectURL(f));
      a.onloadedmetadata = () => res(Number.isFinite(a.duration) ? a.duration : 60);
      a.onerror = () => res(60);
    });
    setClip({ audio, mime: f.type || 'audio/mpeg', sec: Math.max(1, Math.round(sec)), at: new Date().toISOString() });
  };

  function setClip(c: Dispatch | null) {
    setOriginal(c);
    setDraft(c);
    setFx(null);
  }
  const cook = async (f: Fx | null) => {
    if (!original) return;
    if (!f) return setDraft(original), setFx(null);
    setCooking(true);
    try {
      const out = await renderFx(await decodeMono(original.audio), f);
      setDraft({ audio: out.wav, mime: 'audio/wav', sec: Math.max(1, Math.min(120, Math.round(out.sec))), at: new Date().toISOString() });
      setFx(f);
      if (out.trimmed) toast('Trimmed the end so it fits: effects like the troll make a clip longer.', 'ok');
    } catch (e) {
      toast(`That effect did not work on this phone: ${e instanceof Error ? e.message : String(e)}`, 'err');
    } finally {
      setCooking(false);
    }
  };

  const publish = async () => {
    if (!draft) return;
    if (draft.audio.length > DISPATCH_MAX_BYTES) return toast(`Too big (${Math.round(draft.audio.length / 1000)} KB): keep it under a minute, or export at 32–48 kbit/s mono.`, 'err');
    if (draft.sec > 120) return toast('Keep it under two minutes.', 'err');
    try {
      await account.train!.saveDispatch({ ...draft, ...(title.trim() ? { title: title.trim() } : {}) });
      setClip(null);
      reload();
      toast('Published: pupils can play it on the Train page and the gym-wall screen.', 'ok');
    } catch (e) {
      toast(`Not published: ${e instanceof Error ? e.message : String(e)}`, 'err');
    }
  };

  return (
    <div className="dp-rec">
      <p className="small muted" style={{ marginTop: 0 }}>
        Optional. Pupils hear it on the Train page and the gym-wall screen, and can replay it in funny voices. Not a performer? Record five seconds of anything (“Get on the treadmill, you magnificent mountain goats!”), or remix last week’s, and let the Voice Lab do the rest. Praise the squad, never single anyone out.
      </p>
      <ol className="small dp-script">
        {prompt.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ol>
      {current && !draft && (
        <p className="small">
          Live now: {formatTime(current.sec)}, recorded {formatShortDate(current.at.slice(0, 10))}.
        </p>
      )}
      <div className="row">
        {rec ? (
          <button className="btn btn-accent" onClick={() => rec.stop()}>
            ■ Stop ({formatTime(Math.round(secs))} / 1:15)
          </button>
        ) : (
          <button className="btn btn-primary" onClick={record} disabled={typeof MediaRecorder === 'undefined'}>
            ● Record
          </button>
        )}
        <input ref={fileRef} type="file" accept="audio/*" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
        <button className="btn" onClick={() => fileRef.current?.click()} disabled={!!rec}>
          Choose an audio file
        </button>
        {current && !draft && (
          <button className="btn" onClick={() => setClip({ ...current, title: undefined })} disabled={!!rec}>
            🎛 Remix the live one
          </button>
        )}
      </div>
      {draft && draftUrl && (
        <div className="dp-draft">
          <div className="dp-fx" role="group" aria-label="Voice Lab">
            <span className="small">🧪 Voice Lab:</span>
            <button className={`btn btn-sm${fx === null ? ' btn-primary' : ''}`} onClick={() => cook(null)} disabled={cooking}>
              As recorded
            </button>
            {FX.map((f) => (
              <button key={f.key} className={`btn btn-sm${fx === f.key ? ' btn-primary' : ''}`} onClick={() => cook(f.key)} disabled={cooking}>
                {f.label}
              </button>
            ))}
            {cooking && <span className="small muted">Cooking…</span>}
          </div>
          <audio controls src={draftUrl} />
          <input className="input" placeholder="Title (optional), e.g. Week 3: into the mountains" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
          <div className="row">
            <button className="btn" onClick={() => setClip(null)}>
              Discard
            </button>
            <button className="btn btn-accent" onClick={publish}>
              Publish ({Math.round(draft.audio.length / 1000)} KB)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
