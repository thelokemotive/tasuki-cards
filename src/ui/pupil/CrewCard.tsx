// Crew on the Trail page: who nudged you this week, how many of your crew have kept their week, and the way in.
// Shown only once the head coach has switched Crew on (see CrewPage).
import { useEffect, useMemo, useState } from 'react';
import { useAccount, type CheerRec, type NudgeRec } from '../cloud/account';
import { CongratsPopup } from './Congrats';
import { useData } from '../data/DataContext';
import { Link } from '../router';
import { crewBoard, crewFeed, liveFollows, nudgeOf, type CrewPrefs } from '../../engine/crew';
import { isoWeek } from '../../engine/dates';
import { displayName } from '../../engine/display';

export function CrewCard({ athleteId }: { athleteId: string }) {
  const account = useAccount();
  const cloud = account?.crewOpen ? account.crew : undefined;
  const { derived, today, snapshot } = useData();
  const [prefs, setPrefs] = useState<CrewPrefs | null>();
  const [nudges, setNudges] = useState<NudgeRec[]>([]);
  const [cheers, setCheers] = useState<CheerRec[]>([]);
  const week = isoWeek(today);
  useEffect(() => {
    if (!cloud) return;
    cloud.mine().then(setPrefs, () => setPrefs(null));
    // Congrats sent to this card play as a cartoon here too (the Trail page is where pupils land).
    cloud.cheersTo([athleteId]).then(setCheers, () => undefined);
    cloud
      .claim()
      .then((c) => (c?.approved && c.athleteId === athleteId ? cloud.nudgesTo(athleteId, week) : []))
      .then(setNudges, () => undefined);
  }, [cloud, athleteId, week]);
  const holidays = useMemo(() => new Set(snapshot.calendar.holidayWeeks), [snapshot]);
  const view = useMemo(() => {
    if (!prefs) return { follows: [] as string[], kept: 0, news: 0 };
    const muted = new Set(prefs.muted);
    const follows = liveFollows(prefs, derived);
    const kept = crewBoard(derived, athleteId, follows, today, holidays).filter((r) => !r.me && r.status === 'kept').length;
    const news = crewFeed(derived, follows.filter((id) => !muted.has(id)), today, derived.config, 7).length;
    return { follows, kept, news };
  }, [prefs, derived, athleteId, today, holidays]);
  if (!cloud || prefs === undefined) return null;
  const muted = new Set(prefs?.muted ?? []);
  const fromCrew = prefs?.nudges === false ? [] : nudges.filter((n) => !muted.has(n.from) && derived.athletes.has(n.from));
  const first = (id: string) => displayName(derived.athletes.get(id)!.athlete).split(' ')[0];
  return (
    <section className="trail-panel">
      <CongratsPopup me={athleteId} cheers={cheers} derived={derived} muted={prefs?.muted ?? []} />
      <h2 className="trail-h">🤝 Your crew</h2>
      <div className="crew-card-lines">
        {fromCrew.map((n) => (
          <div key={n.id} className="small">
            {nudgeOf(n.kind).emoji} <strong>{first(n.from)}</strong> nudged you: {nudgeOf(n.kind).text}
          </div>
        ))}
        {view.follows.length ? (
          <div className="small">
            {view.kept} of {view.follows.length} have kept this week{view.news ? ` · ${view.news} new from your crew` : ''}
          </div>
        ) : (
          <div className="small muted">Follow the runners you train with: cheer their PBs and keep your weeks going together.</div>
        )}
      </div>
      <Link className="btn btn-sm" to="/crew">
        {view.follows.length ? 'Open Crew' : 'Build your crew'}
      </Link>
    </section>
  );
}
