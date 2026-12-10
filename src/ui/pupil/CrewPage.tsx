// Crew (Dec 2026), the pupil's side: follow runners, see their news, a crew board with weeks run together, and
// cheers and nudges picked from fixed lists (Strava's kudos, Duolingo's friend streaks and nudges). There is no
// free text anywhere, so pupils still cannot message each other. Everything shown is already on the cards and
// boards; cheers and nudges carry a pupil's name only once a coach has confirmed which card is theirs.
// Off until the head coach switches it on; the website only.
import './pupil.css';
import { useEffect, useMemo, useState } from 'react';
import { CongratsPopup } from './Congrats';
import { epicTitle, nextRung, schoolYearStart, totalsSince } from '../../engine/feats';
import { useAccount, type CheerRec, type CrewClaim, type NudgeRec } from '../cloud/account';
import { useData } from '../data/DataContext';
import { useToast } from '../components/Toast';
import { Link } from '../router';
import { useMyCard } from './local';
import { chime } from './juice';
import { CHEERS, CREW_LIMITS, DEFAULT_CREW_PREFS, NUDGES, cheerCounts, cheerId, crewBoard, crewFeed, liveFollows, nudgeOf, toggleFollow, toggleMute, type CheerKind, type CrewPrefs, type CrewRow, type NudgeKind } from '../../engine/crew';
import { daysBetween, formatShortDate, isoWeek } from '../../engine/dates';
import { displayName } from '../../engine/display';
import type { WeekStatus } from '../../engine/trail';

const STATUS: Record<WeekStatus, { label: string; cls: string }> = {
  kept: { label: '✓ kept', cls: 'crew-kept' },
  pending: { label: 'with the coach', cls: 'crew-pending' },
  open: { label: 'still to run', cls: 'crew-open' },
  holiday: { label: 'holiday', cls: 'crew-rest' },
  frozen: { label: 'frozen', cls: 'crew-rest' },
};

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function CrewPage() {
  const account = useAccount();
  const cloud = account?.crew;
  const { derived, today, snapshot } = useData();
  const toast = useToast();
  const [me] = useMyCard();
  const week = isoWeek(today);
  const holidays = useMemo(() => new Set(snapshot.calendar.holidayWeeks), [snapshot]);
  const [open, setOpen] = useState<boolean>();
  const [prefs, setPrefs] = useState<CrewPrefs>(DEFAULT_CREW_PREFS);
  const [claim, setClaim] = useState<CrewClaim | null>(null);
  const [cheers, setCheers] = useState<CheerRec[]>([]);
  const [given, setGiven] = useState<CheerRec[]>([]);
  const [toMe, setToMe] = useState<NudgeRec[]>([]);
  const [sent, setSent] = useState<NudgeRec[]>([]);
  const [busy, setBusy] = useState('');
  const [search, setSearch] = useState('');
  const [choosing, setChoosing] = useState<string>();

  useEffect(() => {
    cloud?.isOpen().then(setOpen, () => setOpen(false));
  }, [cloud]);
  useEffect(() => {
    if (!cloud || !open) return;
    cloud.mine().then((p) => p && setPrefs(p), () => undefined);
    cloud.claim().then(setClaim, () => undefined);
    cloud.nudgesSent(week).then(setSent, () => undefined);
  }, [cloud, open, week]);

  const linked = claim?.approved && claim.athleteId === me ? me : undefined;
  const follows = useMemo(() => liveFollows(prefs, derived), [prefs, derived]);
  const followKey = follows.join(',');
  useEffect(() => {
    if (!cloud || !open) return;
    const ids = [...follows, ...(me ? [me] : [])];
    if (ids.length) cloud.cheersTo(ids).then(setCheers, () => undefined);
  }, [cloud, open, followKey, me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!cloud || !open || !linked) return;
    cloud.cheersFrom(linked).then(setGiven, () => undefined);
    cloud.nudgesTo(linked, week).then(setToMe, () => undefined);
  }, [cloud, open, linked, week]);

  const muted = useMemo(() => new Set(prefs.muted), [prefs.muted]);
  const feed = useMemo(() => crewFeed(derived, follows.filter((id) => !muted.has(id)), today, derived.config, 14), [derived, follows, muted, today]);
  const board = useMemo(() => (me ? crewBoard(derived, me, follows, today, holidays) : []), [derived, me, follows, today, holidays]);

  if (!cloud) {
    return (
      <section className="trail-panel">
        <h1 className="trail-h">Crew</h1>
        <p className="small muted" style={{ margin: 0 }}>Crew works on the school website, signed in with your school account.</p>
      </section>
    );
  }
  if (open === undefined) return <p className="muted">Loading…</p>;
  if (!open) {
    return (
      <section className="trail-panel">
        <h1 className="trail-h">Crew</h1>
        <p className="small muted" style={{ margin: 0 }}>Crew is not open yet. Your coach switches it on.</p>
      </section>
    );
  }
  if (!me || !derived.athletes.has(me)) {
    return (
      <section className="trail-panel">
        <h1 className="trail-h">Crew</h1>
        <p className="small" style={{ margin: '0 0 10px' }}>Choose your card on the Trail page first, then come back to build your crew.</p>
        <Link className="btn-press btn-press-ai" to="/">
          ⛰ Trail
        </Link>
      </section>
    );
  }

  const save = (next: CrewPrefs, done?: string) => {
    if (next === prefs) return;
    setPrefs(next);
    cloud.save(next).then(
      () => done && toast(done, 'ok'),
      (e) => toast(`Could not save: ${errText(e)}`, 'err'),
    );
  };
  const name = (id: string) => {
    const d = derived.athletes.get(id);
    return d ? displayName(d.athlete) : 'A runner';
  };
  const first = (id: string) => name(id).split(' ')[0];

  const askCoach = () => {
    setBusy('claim');
    cloud
      .setClaim(me)
      .then(
        () => {
          setClaim({ uid: '', athleteId: me, approved: false });
          toast('Sent. Your coach will confirm it.', 'ok');
        },
        (e) => toast(`Could not send: ${errText(e)}`, 'err'),
      )
      .finally(() => setBusy(''));
  };

  const cheer = (perfId: string, to: string, kind: CheerKind) => {
    if (!linked) return;
    const mine = given.find((c) => c.perfId === perfId);
    const id = cheerId(linked, perfId);
    setBusy(id);
    const rec: CheerRec = { id, from: linked, to, perfId, kind, date: today };
    const undo = mine?.kind === kind;
    (undo ? cloud.uncheer(id) : cloud.cheer({ from: linked, to, perfId, kind, date: today }))
      .then(
        () => {
          setGiven((g) => [...g.filter((c) => c.id !== id), ...(undo ? [] : [rec])]);
          setCheers((cs) => [...cs.filter((c) => c.id !== id), ...(undo ? [] : [rec])]);
          if (!undo) chime('tap');
        },
        (e) => toast(`Could not cheer: ${errText(e)}`, 'err'),
      )
      .finally(() => setBusy(''));
  };

  const nudge = (to: string, kind: NudgeKind) => {
    if (!linked) return;
    setBusy(`n:${to}`);
    cloud
      .nudge({ from: linked, to, kind, week })
      .then(
        () => {
          setSent((s) => [...s, { id: `${linked}_${to}_${week}`, from: linked, to, kind, week }]);
          setChoosing(undefined);
          chime('step');
          toast(`Nudge sent to ${first(to)}`, 'ok');
        },
        (e) => toast(`Could not nudge: ${errText(e)}`, 'err'),
      )
      .finally(() => setBusy(''));
  };

  const myCheers = cheers.filter((c) => c.to === me && !muted.has(c.from) && daysBetween(c.date, today) < 14);
  const myCounts = CHEERS.map((c) => ({ ...c, n: myCheers.filter((x) => x.kind === c.key).length })).filter((c) => c.n);
  const nudgedMe = prefs.nudges ? toMe.filter((n) => !muted.has(n.from) && derived.athletes.has(n.from)) : [];
  const mine = derived.athletes.get(me)!;
  const q = search.trim().toLowerCase();
  const candidates = [...derived.athletes.values()]
    .filter((d) => d.athlete.active && !d.athlete.hiddenOnline && d.athlete.id !== me && !follows.includes(d.athlete.id) && !muted.has(d.athlete.id))
    .filter((d) => !q || displayName(d.athlete).toLowerCase().includes(q))
    .sort((a, b) => Number(b.athlete.yearGroup === mine.athlete.yearGroup) - Number(a.athlete.yearGroup === mine.athlete.yearGroup) || displayName(a.athlete).localeCompare(displayName(b.athlete)))
    .slice(0, q ? 20 : 8);
  const full = follows.length >= CREW_LIMITS.follows;

  // The pupils' copy has no gym sessions, so runs logged in Train only show through the feats already passed.
  const seen = totalsSince(mine.perfs, schoolYearStart(today), today);
  const top = (m: 'climb' | 'km') => Math.max(0, ...(mine.feats ?? []).filter((f) => f.metric === m).map((f) => f.at));
  const myTotals = { climb: Math.max(seen.climb, top('climb')), km: Math.max(seen.km, top('km')) };
  const rung = nextRung(myTotals);
  return (
    <div className="stack crew">
      <CongratsPopup me={me} cheers={cheers} derived={derived} muted={prefs.muted} />
      <section className="trail-panel">
        <h1 className="trail-h" style={{ fontSize: '1.3rem' }}>
          Your crew
        </h1>
        <p className="crew-title" data-testid="epic-title">
          Your crew knows you as <strong>{epicTitle(mine.athlete)}</strong>
          {rung ? (
            <span className="small muted">
              {' '}
              · {rung.metric === 'climb' ? `${rung.left} m more climbing` : `${rung.left} km more`} and they hear you reached {rung.what}.
            </span>
          ) : null}
        </p>
        <p className="small" style={{ margin: 0 }}>
          Follow the runners you train with. See their PBs and badges, keep your weeks going together, and cheer them on. Cheers and nudges are picked from a fixed list: there are no messages or comments.
        </p>
        {!linked && (
          <div className="crew-claim">
            {claim && claim.athleteId === me ? (
              <span className="small">⏳ Waiting for your coach to confirm that {name(me)} is your card. Until then you can follow runners, but not cheer or nudge.</span>
            ) : (
              <>
                <span className="small">To cheer and nudge, your coach confirms that {name(me)} is your card (they see your school name).</span>
                <button className="btn-press btn-press-ai" disabled={busy === 'claim'} onClick={askCoach}>
                  Ask my coach
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {nudgedMe.length > 0 && (
        <section className="trail-panel crew-nudged">
          {nudgedMe.map((n) => {
            const x = nudgeOf(n.kind);
            return (
              <div key={n.id} className="crew-nudge-line">
                <span className="crew-emoji" aria-hidden="true">
                  {x.emoji}
                </span>
                <span>
                  <strong>{first(n.from)}</strong> nudged you: {x.text}
                </span>
              </div>
            );
          })}
        </section>
      )}

      <section className="trail-panel">
        <h2 className="trail-h">This week</h2>
        {follows.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>Follow a few runners below and your crew board appears here.</p>
        ) : (
          <ol className="crew-board">
            {board.map((r) => (
              <BoardRow
                key={r.athleteId}
                r={r}
                canNudge={!!linked && r.nudgeable && prefs.nudges}
                sent={sent.find((n) => n.to === r.athleteId)?.kind}
                choosing={choosing === r.athleteId}
                busy={busy === `n:${r.athleteId}`}
                onChoose={() => setChoosing(choosing === r.athleteId ? undefined : r.athleteId)}
                onNudge={(k) => nudge(r.athleteId, k)}
                onUnfollow={() => save(toggleFollow(prefs, me, r.athleteId, derived), `Unfollowed ${first(r.athleteId)}`)}
                onMute={() => save(toggleMute(prefs, r.athleteId), `Muted ${first(r.athleteId)}: you will not see their cheers or nudges`)}
              />
            ))}
          </ol>
        )}
        {follows.length > 0 && <p className="tiny muted" style={{ margin: '8px 0 0' }}>🤝 weeks in a row you have both kept. A nudge goes to a runner whose week is still open: one a week each.</p>}
      </section>

      {myCounts.length > 0 && (
        <section className="trail-panel">
          <h2 className="trail-h">Cheers on your runs</h2>
          <div className="crew-cheer-sum">
            {myCounts.map((c) => (
              <span key={c.key} className="crew-cheer-count" title={c.label}>
                {c.emoji} {c.n}
              </span>
            ))}
            <span className="small muted">in the last two weeks</span>
          </div>
        </section>
      )}

      <section className="trail-panel">
        <h2 className="trail-h">Crew news</h2>
        {feed.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>{follows.length ? 'No news from your crew in the last two weeks yet.' : 'News from the runners you follow shows here: legendary feats, PBs, stat rises, badges and streaks.'}</p>
        ) : (
          <ul className="crew-feed">
            {feed.map((x) => {
              const counts = x.perfId ? cheerCounts(cheers, x.perfId, prefs.muted) : [];
              const myKind = x.perfId ? given.find((c) => c.perfId === x.perfId)?.kind : undefined;
              return (
                <li key={x.id} className="crew-item">
                  <span className="crew-emoji" aria-hidden="true">
                    {x.icon}
                  </span>
                  <div className="crew-item-body">
                    <div>{x.text}</div>
                    {x.quip && <div className="small crew-quip">{x.quip}</div>}
                    <div className="tiny muted">{formatShortDate(x.date)}</div>
                    {x.perfId && (
                      <div className="crew-cheers">
                        {CHEERS.map((c) => {
                          const n = counts.find((k) => k.kind === c.key)?.n ?? 0;
                          return (
                            <button
                              key={c.key}
                              className={`crew-cheer ${myKind === c.key ? 'mine' : ''}`}
                              disabled={!linked || busy === cheerId(linked, x.perfId!)}
                              title={linked ? c.label : 'Your coach confirms your card first'}
                              aria-label={`${c.label}${n ? `, ${n}` : ''}`}
                              aria-pressed={myKind === c.key}
                              onClick={() => cheer(x.perfId!, x.athleteId, c.key)}
                            >
                              {c.emoji}
                              {n > 0 && <span className="crew-n">{n}</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="trail-panel">
        <h2 className="trail-h">
          Find runners <span className="tiny muted">({follows.length} of {CREW_LIMITS.follows})</span>
        </h2>
        <input className="input" type="search" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search runners by name" />
        <ul className="crew-find">
          {candidates.map((d) => (
            <li key={d.athlete.id}>
              <span>
                {displayName(d.athlete)} <span className="tiny muted">{d.athlete.yearGroup}</span>
              </span>
              <button className="btn btn-sm" disabled={full} onClick={() => save(toggleFollow(prefs, me, d.athlete.id, derived), `Following ${first(d.athlete.id)}`)}>
                + Follow
              </button>
            </li>
          ))}
          {candidates.length === 0 && <li className="small muted">{q ? 'Nobody by that name.' : 'You follow everyone!'}</li>}
        </ul>
        {full && <p className="tiny muted" style={{ margin: '6px 0 0' }}>{CREW_LIMITS.follows} is the most: unfollow someone to add another.</p>}
      </section>

      <section className="trail-panel">
        <h2 className="trail-h">Your choices</h2>
        <label className="crew-toggle">
          <input type="checkbox" checked={prefs.news} onChange={(e) => save({ ...prefs, news: e.target.checked }, e.target.checked ? 'Crew news on Monday mornings' : 'No crew news on your phone')} />
          <span className="small">Monday morning: a round-up of your crew's week on this phone (needs trail reminders on, on the Trail page)</span>
        </label>
        <label className="crew-toggle">
          <input type="checkbox" checked={prefs.nudges} onChange={(e) => save({ ...prefs, nudges: e.target.checked }, e.target.checked ? 'Nudges on' : 'Nudges off')} />
          <span className="small">Nudges: let your crew nudge you when your week is still open, and nudge them</span>
        </label>
        {prefs.muted.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <div className="tiny muted">Muted (you do not see their cheers or nudges; they are not told)</div>
            <ul className="crew-find">
              {prefs.muted.map((id) => (
                <li key={id}>
                  <span>{name(id)}</span>
                  <button className="btn btn-sm" onClick={() => save(toggleMute(prefs, id), `Unmuted ${first(id)}`)}>
                    Unmute
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="tiny muted" style={{ margin: '10px 0 8px' }}>
          Your coaches can see every cheer and nudge. Something wrong? Mute the runner and tell your coach.
        </p>
        <button
          className="btn btn-sm"
          onClick={() => {
            if (!window.confirm('Leave Crew? This forgets who you follow and your link to your card.')) return;
            cloud.leave().then(
              () => {
                setPrefs(DEFAULT_CREW_PREFS);
                setClaim(null);
                toast('You have left Crew', 'ok');
              },
              (e) => toast(`Could not: ${errText(e)}`, 'err'),
            );
          }}
        >
          Leave Crew
        </button>
      </section>
    </div>
  );
}

function BoardRow(p: {
  r: CrewRow;
  canNudge: boolean;
  sent?: NudgeKind;
  choosing: boolean;
  busy: boolean;
  onChoose: () => void;
  onNudge: (k: NudgeKind) => void;
  onUnfollow: () => void;
  onMute: () => void;
}) {
  const { r } = p;
  const s = STATUS[r.status];
  return (
    <li className={`crew-row ${r.me ? 'crew-me' : ''}`}>
      <div className="crew-row-main">
        <span className="crew-name">{r.me ? `${r.name} (you)` : r.name}</span>
        <span className={`crew-status ${s.cls}`}>{s.label}</span>
        <span className="crew-streak" title="Weeks in a row">
          🔥 {r.streak}
        </span>
        {r.together != null && r.together > 0 && (
          <span className="crew-together" title="Weeks in a row you have both kept">
            🤝 {r.together}
          </span>
        )}
        {!r.me && (
          <span className="crew-actions">
            {p.sent ? (
              <span className="tiny muted">{nudgeOf(p.sent).emoji} nudged</span>
            ) : (
              p.canNudge && (
                <button className="btn btn-sm crew-nudge-btn" onClick={p.onChoose} aria-expanded={p.choosing}>
                  👉 Nudge
                </button>
              )
            )}
            <button className="crew-icon-btn" onClick={p.onUnfollow} title="Unfollow" aria-label={`Unfollow ${r.name}`}>
              ✕
            </button>
            <button className="crew-icon-btn" onClick={p.onMute} title="Mute" aria-label={`Mute ${r.name}`}>
              🔇
            </button>
          </span>
        )}
      </div>
      {p.choosing && !p.sent && (
        <div className="crew-presets">
          {NUDGES.map((n) => (
            <button key={n.key} className="btn btn-sm" disabled={p.busy} onClick={() => p.onNudge(n.key)}>
              {n.emoji} {n.text}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
