// Coach: pupil feedback, one way (src/engine/feedback.ts). How each workout felt, workout notes, and app reports
// from the "v1 field test" box. Read it weekly; there is no reply button, by design. Coach-only: never project it.
import { useEffect, useMemo, useState } from 'react';
import { useAccount } from '../cloud/account';
import { useData } from '../data/DataContext';
import { useToast } from '../components/Toast';
import { Panel } from '../components/common';
import { fullName } from '../../engine/display';
import { addDays, formatShortDate } from '../../engine/dates';
import { WORKOUTS } from '../../engine/winterCoach/library';
import { CATEGORIES, FEELS, feelByWorkout, type Feedback, type Feel } from '../../engine/feedback';

const FEEL_ORDER: Feel[] = ['too_easy', 'just_right', 'tough', 'too_hard', 'not_finished'];
const workoutTitle = (id: string, card?: string) => {
  const w = WORKOUTS.find((x) => x.id === id);
  return w ? `${card ?? w.card} ${w.title}` : card === 'R' ? 'Run outside' : (card ?? id);
};

export function FeedbackPage() {
  const account = useAccount();
  const cloud = account && !account.viewer ? account.feedback : undefined;
  const { fullSnapshot, today } = useData();
  const toast = useToast();
  const [items, setItems] = useState<Feedback[]>([]);
  const [range, setRange] = useState<'week' | 'all'>('week');
  useEffect(() => (cloud ? cloud.watchAll(setItems) : undefined), [cloud]);

  const since = addDays(today, -7);
  const shown = useMemo(
    () => items.filter((f) => range === 'all' || (f.at ?? '').slice(0, 10) >= since).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')),
    [items, range, since],
  );
  const feels = useMemo(() => feelByWorkout(shown), [shown]);
  const who = (f: Feedback) => {
    const a = f.athleteId ? fullSnapshot.athletes.find((x) => x.id === f.athleteId) : undefined;
    return a ? fullName(a) : (f.name ?? f.email ?? 'Unknown');
  };

  if (!cloud)
    return (
      <Panel title="Pupil feedback">
        <p>Pupil feedback arrives on the website (tasuki-cards.web.app) when you are signed in as a coach. The offline file cannot receive it.</p>
      </Panel>
    );

  return (
    <div className="stack">
      <Panel
        title="Pupil feedback"
        actions={
          <select className="select" value={range} onChange={(e) => setRange(e.target.value as 'week' | 'all')} aria-label="Show">
            <option value="week">Last 7 days</option>
            <option value="all">Everything</option>
          </select>
        }
      >
        <p className="small muted" style={{ marginTop: 0 }}>
          One way: pupils cannot see replies, and there is no reply button. Not checked live, as pupils are told. If a note raises a welfare concern, follow the school&rsquo;s safeguarding procedure. Coach-only: don&rsquo;t project this page.
        </p>
        {!shown.length && <p>No feedback {range === 'week' ? 'in the last 7 days' : 'yet'}.</p>}
      </Panel>

      {feels.length > 0 && (
        <Panel title="How each workout felt">
          <table className="table">
            <thead>
              <tr>
                <th>Workout</th>
                {FEEL_ORDER.map((k) => (
                  <th key={k}>{FEELS[k]}</th>
                ))}
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {feels.map((r) => (
                <tr key={r.workout}>
                  <td>{workoutTitle(r.workout, r.card)}</td>
                  {FEEL_ORDER.map((k) => (
                    <td key={k}>{r.counts[k] || ''}</td>
                  ))}
                  <td>{r.notes || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {shown.length > 0 && (
        <Panel title="Notes and reports">
          {shown.map((f) => (
            <div key={f.id} className="tr-pending" data-testid="feedback-item">
              <div className="row-between">
                <div>
                  <strong>{who(f)}</strong> <span className="small muted">· {f.at ? formatShortDate(f.at.slice(0, 10)) : ''} · {f.kind === 'workout' ? workoutTitle(f.workout ?? '', f.card) : `App${f.category ? `: ${CATEGORIES[f.category]}` : ''}`}</span>
                  {f.feel && <span className="small"> · {FEELS[f.feel]}</span>}
                  {f.hurt && <span className="small tw-caution"> · something hurt</span>}
                </div>
                <button
                  className="btn btn-sm"
                  onClick={() => cloud.remove(f.id).catch((e) => toast(`Not deleted: ${e instanceof Error ? e.message : String(e)}`, 'err'))}
                  aria-label="Delete this feedback"
                >
                  Delete
                </button>
              </div>
              {f.note && <div>“{f.note}”</div>}
              {f.works && <div><span className="small muted">Works:</span> {f.works}</div>}
              {f.broken && <div><span className="small muted">Broken:</span> {f.broken}</div>}
              {f.wish && <div><span className="small muted">Would love:</span> {f.wish}</div>}
              <div className="tiny muted">
                {f.device} · version {f.appVersion}
              </div>
            </div>
          ))}
        </Panel>
      )}
    </div>
  );
}
