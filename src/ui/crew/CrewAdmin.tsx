// Coaches: Crew links to confirm ("this card is mine"), and every cheer and nudge of the last four weeks, each
// with a delete button. A pupil's cheers and nudges carry a name only once a coach has confirmed their link here.
import { useEffect, useMemo, useState } from 'react';
import { useAccount, type CheerRec, type CrewClaim, type NudgeRec } from '../cloud/account';
import { useData } from '../data/DataContext';
import { Panel } from '../components/common';
import { useToast } from '../components/Toast';
import { cheerOf, nudgeOf } from '../../engine/crew';
import { formatShortDate } from '../../engine/dates';
import { fullName } from '../../engine/display';

export function CrewAdmin() {
  const account = useAccount();
  const cloud = account && !account.viewer && !account.preview ? account.crew : undefined;
  const { snapshot } = useData();
  const toast = useToast();
  const [claims, setClaims] = useState<CrewClaim[]>([]);
  const [activity, setActivity] = useState<{ cheers: CheerRec[]; nudges: NudgeRec[] } | null>(null);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => (cloud ? cloud.watchClaims(setClaims) : undefined), [cloud]);
  const names = useMemo(() => new Map(snapshot.athletes.map((a) => [a.id, fullName(a)])), [snapshot.athletes]);
  if (!cloud || !claims.length) return null;
  const card = (id: string) => names.get(id) ?? 'a card no longer on the roster';
  const waiting = claims.filter((c) => !c.approved);
  const confirmed = claims.filter((c) => c.approved);
  const takenBy = new Map(confirmed.map((c) => [c.athleteId, c]));
  const act = (p: Promise<void>, done: string) => p.then(() => toast(done, 'ok'), (e) => toast(`Could not: ${e instanceof Error ? e.message : e}`, 'err'));
  const who = (c: CrewClaim) => [c.name, c.email].filter(Boolean).join(' · ') || 'A school account';
  return (
    <Panel title={`Crew${waiting.length ? `: ${waiting.length} to confirm` : ''}`}>
      {waiting.length > 0 && (
        <>
          <p className="small muted" style={{ marginTop: 0 }}>
            Confirm only if the school account is that runner. Until then the pupil can follow runners but not cheer or nudge.
          </p>
          <ul className="list-plain stack-sm">
            {waiting.map((c) => {
              const other = takenBy.get(c.athleteId);
              return (
                <li key={c.uid} className="row-between">
                  <span>
                    <strong>{who(c)}</strong> says they are <strong>{card(c.athleteId)}</strong>
                    {other && <span className="tiny acct-warn"> · already confirmed for {who(other)}</span>}
                  </span>
                  <span className="row">
                    <button className="btn btn-sm btn-primary" onClick={() => act(cloud.approve(c.uid, true), `Confirmed: ${card(c.athleteId)}`)}>
                      Confirm
                    </button>
                    <button className="btn btn-sm" onClick={() => act(cloud.removeClaim(c.uid), 'Removed')}>
                      Not them
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="row" style={{ marginTop: 8 }}>
        <span className="small muted">{confirmed.length} confirmed</span>
        <button className="btn btn-sm" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
          {showAll ? 'Hide' : 'Confirmed links'}
        </button>
        <button className="btn btn-sm" onClick={() => cloud.recent().then(setActivity, (e) => toast(`Could not load: ${e instanceof Error ? e.message : e}`, 'err'))}>
          Cheers and nudges (4 weeks)
        </button>
      </div>
      {showAll && (
        <ul className="list-plain stack-sm" style={{ marginTop: 8 }}>
          {confirmed.map((c) => (
            <li key={c.uid} className="row-between">
              <span className="small">
                {who(c)} → {card(c.athleteId)}
              </span>
              <button className="btn btn-sm" onClick={() => act(cloud.approve(c.uid, false), 'Taken back: no more cheers or nudges from this account until confirmed again')}>
                Take back
              </button>
            </li>
          ))}
        </ul>
      )}
      {activity && (
        <div style={{ marginTop: 8 }}>
          {activity.cheers.length + activity.nudges.length === 0 && <p className="small muted">No cheers or nudges in the last four weeks.</p>}
          <ul className="list-plain stack-sm">
            {activity.nudges.map((n) => (
              <li key={n.id} className="row-between">
                <span className="small">
                  {nudgeOf(n.kind).emoji} {card(n.from)} nudged {card(n.to)} · {n.week}
                </span>
                <button className="btn btn-sm" onClick={() => act(cloud.removeNudge(n.id).then(() => setActivity({ ...activity, nudges: activity.nudges.filter((x) => x.id !== n.id) })), 'Deleted')}>
                  Delete
                </button>
              </li>
            ))}
            {activity.cheers.map((c) => (
              <li key={c.id} className="row-between">
                <span className="small">
                  {cheerOf(c.kind).emoji} {card(c.from)} cheered {card(c.to)} · {formatShortDate(c.date)}
                </span>
                <button className="btn btn-sm" onClick={() => act(cloud.removeCheer(c.id).then(() => setActivity({ ...activity, cheers: activity.cheers.filter((x) => x.id !== c.id) })), 'Deleted')}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
