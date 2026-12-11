// Pupil feedback widgets (one way; see src/engine/feedback.ts): the feel chips and note on the post-session log,
// and the "v1 field test" box on the Train page. Nothing is ever shown back to the pupil apart from "sent".
import { useState } from 'react';
import { useAccount } from '../cloud/account';
import { useToast } from '../components/Toast';
import { APP_TEXT_MAX, CATEGORIES, deviceSummary, FEELS, NOTE_MAX, ONE_WAY_NOTICE, prepareFeedback, type Feel, type FeedbackCategory, type NewFeedback } from '../../engine/feedback';

declare const __BUILD_DATE__: string;
export const APP_VERSION = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : 'dev';
export const thisDevice = () => (typeof navigator === 'undefined' ? 'Other' : deviceSummary(navigator.userAgent, window.innerWidth, window.innerHeight));

/** Sends a feedback item if this is a signed-in pupil; returns false in the coach's preview or offline file. */
export function useSendFeedback(): { canSend: boolean; send: (f: Omit<NewFeedback, 'appVersion' | 'device'>) => Promise<boolean> } {
  const account = useAccount();
  const cloud = account?.viewer && !account.preview ? account.feedback : undefined;
  return {
    canSend: !!cloud,
    async send(f) {
      const ready = prepareFeedback({ ...f, appVersion: APP_VERSION, device: thisDevice() });
      if (!ready || !cloud) return false;
      await cloud.submit(ready);
      return true;
    },
  };
}

export function FeelPicker({ feel, onFeel, note, onNote }: { feel: Feel | null; onFeel: (f: Feel | null) => void; note: string; onNote: (s: string) => void }) {
  return (
    <div className="fb-feel">
      <div className="small">How did that workout feel? (optional)</div>
      <div className="tc-pick" role="group" aria-label="How did that workout feel?">
        {(Object.keys(FEELS) as Feel[]).map((k) => (
          <button key={k} type="button" className={`btn btn-sm ${feel === k ? 'btn-primary' : ''}`} aria-pressed={feel === k} onClick={() => onFeel(feel === k ? null : k)}>
            {FEELS[k]}
          </button>
        ))}
      </div>
      <textarea
        className="input fb-note"
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        onChange={(e) => onNote(e.target.value)}
        placeholder="Anything clunky or great in this workout? e.g. “Rest was short on set 3”. EN / 日本語 / 中文 / 한국어"
        aria-label="Note about this workout (optional)"
      />
      <div className="tiny muted">
        {note.length}/{NOTE_MAX} · {ONE_WAY_NOTICE}
      </div>
    </div>
  );
}

/** Train page: "Built with the squad · v1 field test". */
export function FieldTestBox({ athleteId }: { athleteId?: string }) {
  const { canSend, send } = useSendFeedback();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FeedbackCategory | null>(null);
  const [works, setWorks] = useState('');
  const [broken, setBroken] = useState('');
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const empty = !category && !works.trim() && !broken.trim() && !wish.trim();
  if (!open)
    return (
      <div className="fb-entry">
        <button className="btn" onClick={() => setOpen(true)} data-testid="field-test-open">
          🧪 Built with the squad: give feedback (v1 field test)
        </button>
      </div>
    );
  const box = (label: string, value: string, set: (s: string) => void, ph: string) => (
    <label className="fb-box">
      <span className="small">{label}</span>
      <textarea className="input" rows={2} maxLength={APP_TEXT_MAX} value={value} onChange={(e) => set(e.target.value)} placeholder={ph} />
    </label>
  );
  return (
    <section className="panel fb-panel" aria-label="Give feedback">
      <h2>Built with the squad: v1 field test</h2>
      <p className="small" style={{ marginTop: 0 }}>
        You are testing the first version of this app. Tell Mr Loke what works, what breaks and what you would love. Fill in any one box. He reads them each week; your name comes with it.
      </p>
      <div className="tc-pick" role="group" aria-label="What is it about?">
        {(Object.keys(CATEGORIES) as FeedbackCategory[]).map((k) => (
          <button key={k} type="button" className={`btn btn-sm ${category === k ? 'btn-primary' : ''}`} aria-pressed={category === k} onClick={() => setCategory(category === k ? null : k)}>
            {CATEGORIES[k]}
          </button>
        ))}
      </div>
      {box('What’s working well?', works, setWorks, 'e.g. “Love the moving figures”')}
      {box('What’s annoying, confusing or broken?', broken, setBroken, 'e.g. “Chime stopped my Spotify on iPhone”. EN / 日本語 / 中文 / 한국어')}
      {box('What would you love to see added?', wish, setWish, 'e.g. “A stretching card for after skiing”')}
      <p className="tiny muted">{ONE_WAY_NOTICE} Your phone type and screen size are sent with it, to help fix bugs. Never your location.</p>
      <div className="row">
        <button className="btn" onClick={() => setOpen(false)}>
          Close
        </button>
        <button
          className="btn btn-accent"
          disabled={empty || busy}
          data-testid="field-test-send"
          onClick={async () => {
            if (!canSend) return toast('Preview: nothing is sent.', 'ok');
            setBusy(true);
            try {
              await send({ kind: 'app', ...(athleteId ? { athleteId } : {}), ...(category ? { category } : {}), works, broken, wish });
              toast('Thanks, field tester. Sent to Mr Loke.', 'ok');
              setCategory(null);
              setWorks('');
              setBroken('');
              setWish('');
              setOpen(false);
            } catch (e) {
              toast(`Not sent: ${e instanceof Error ? e.message : String(e)}`, 'err');
            } finally {
              setBusy(false);
            }
          }}
        >
          Send
        </button>
      </div>
    </section>
  );
}
