// Coach: training logs from the app and the gym desk. Trusted runners' logs are saved as soon as a coach's
// device sees them; runners marked "check" (and anything odd) wait here, where the coach can ask for evidence.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAccount } from '../cloud/account';
import { useData } from '../data/DataContext';
import { useToast } from '../components/Toast';
import { Panel } from '../components/common';
import { Link } from '../router';
import { fullName } from '../../engine/display';
import { formatShortDate } from '../../engine/dates';
import { approveTrainLogs, questionText, reviewTrainLog, TRAIN_ANSWERS, TRAIN_QUESTIONS, type TrainLog, type TrainQuestion } from '../../engine/winterCoach/logs';
import { WORKOUTS } from '../../engine/winterCoach/library';

const label = (log: TrainLog) => {
  const w = log.workout ? WORKOUTS.find((x) => x.id === log.workout) : undefined;
  return `${log.card === 'R' ? 'Run outside' : w ? `${log.card}${log.tier ?? ''} ${w.title}` : `Card ${log.card}${log.tier ?? ''}`} · ${log.minutes} min · effort ${log.effort}/10${log.km ? ` · ${log.km} km` : ''}${log.climbM ? ` · ${log.climbM} m climb` : ''}${log.file ? ` · from a ${log.file.toUpperCase()} file` : ''}${log.bodyweight ? ' · bodyweight' : ''}`;
};

export function TrainInbox() {
  const account = useAccount();
  const cloud = account?.train;
  const { fullSnapshot: snapshot, config, today, commit } = useData();
  const toast = useToast();
  const [logs, setLogs] = useState<TrainLog[]>([]);
  const busy = useRef(new Set<string>());
  useEffect(() => (cloud && !account?.viewer ? cloud.watchAll(setLogs) : undefined), [cloud, account?.viewer]);
  const reviews = useMemo(() => logs.map((log) => ({ log, review: reviewTrainLog(log, snapshot, today) })), [logs, snapshot, today]);

  // Save trusted runners' logs straight away; drop logs already saved.
  useEffect(() => {
    if (!cloud) return;
    const auto = reviews.filter((r) => (r.review.auto || r.review.duplicate) && !busy.current.has(r.log.id));
    if (!auto.length) return;
    for (const r of auto) busy.current.add(r.log.id);
    const toSave = auto.filter((r) => r.review.auto).map((r) => r.log);
    (async () => {
      if (toSave.length) await commit(approveTrainLogs(toSave, snapshot, config, new Date().toISOString()));
      await Promise.all(auto.map((r) => cloud.remove(r.log.id)));
    })().catch((e) => toast(`Could not save training logs: ${e instanceof Error ? e.message : String(e)}`, 'err'));
  }, [reviews, cloud, commit, snapshot, config, toast]);

  if (!cloud || account?.viewer) return null;
  const waiting = reviews.filter((r) => !r.review.auto && !r.review.duplicate);
  if (!waiting.length) return null;

  const approve = async (log: TrainLog) => {
    await commit(approveTrainLogs([log], snapshot, config, new Date().toISOString()));
    await cloud.remove(log.id);
    toast('Saved.', 'ok');
  };
  const ask = async (log: TrainLog, q: TrainQuestion) => {
    await cloud.query(log.id, q);
    toast('Asked. They answer with one tap in the app.', 'ok');
  };

  return (
    <Panel title={`Training logs to check (${waiting.length})`}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Logs from runners marked “check” (Edit details → App logs) and anything odd wait here. Everyone else’s are saved as soon as this page is open. Gym sessions never change a rating.
      </p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Runner</th>
              <th>Date</th>
              <th>Session</th>
              <th>Sent by</th>
              <th>To check</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {waiting.map(({ log, review }) => (
              <tr key={log.id}>
                <td>{review.athlete ? <Link to={`/athlete/${review.athlete.id}`}>{fullName(review.athlete)}</Link> : log.athleteId}</td>
                <td>{formatShortDate(log.date)}</td>
                <td>
                  {label(log)}
                  {log.hurt && <span className="pill pill-amber" style={{ marginLeft: 6 }}>“!” something hurt</span>}
                </td>
                <td className="small">{log.by === 'staff' ? `Gym desk: ${log.name ?? log.email ?? 'staff'}` : log.name ?? log.email ?? 'pupil'}</td>
                <td className="small">
                  {[...review.warnings, review.athlete?.trust === 'check' ? 'Runner marked “check”.' : ''].filter(Boolean).join(' ')}
                  {log.query && <div className="tiny">You asked: {questionText(log.query)}</div>}
                  {log.answer && <div className="tiny"><strong>They answered:</strong> {TRAIN_ANSWERS[log.answer]}</div>}
                  {!log.answer && log.reply && <div className="tiny"><strong>They said:</strong> {log.reply}</div>}
                </td>
                <td className="nowrap">
                  <button className="btn btn-sm btn-primary" onClick={() => approve(log)}>Save</button>{' '}
                  <select className="select" style={{ width: 'auto', display: 'inline-block' }} aria-label="Ask for evidence" value="" onChange={(e) => e.target.value && ask(log, e.target.value as TrainQuestion)}>
                    <option value="">Ask…</option>
                    {(Object.keys(TRAIN_QUESTIONS) as TrainQuestion[]).map((k) => (
                      <option key={k} value={k}>
                        {TRAIN_QUESTIONS[k]}
                      </option>
                    ))}
                  </select>{' '}
                  <button className="btn btn-sm" onClick={() => cloud.remove(log.id)}>Turn down</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
