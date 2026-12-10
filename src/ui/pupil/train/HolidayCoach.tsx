// Holiday Coach (Train page, from a week before each break to its last day): this break's plan week by week,
// and "Find a run near you" for wherever the runner is staying. The place is typed on the runner's own phone
// and kept there only (browser storage); Tasuki never receives it. Tapping a link opens Google Maps or a web
// search, which the runner chooses to do. See src/engine/winterCoach/holiday.ts and DECISIONS.md.
import { useState } from 'react';
import { Panel } from '../../components/common';
import { useLocal } from '../local';
import { formatShortDate } from '../../../engine/dates';
import type { WhiteSeason } from '../../../engine/config';
import { holidayNow, holidayPlan, runNearLinks, runSafety } from '../../../engine/winterCoach/holiday';

export const HOLIDAY_PLACE_KEY = 'tasuki.holidayPlace';

export function HolidayCoach({ season, today, young }: { season: WhiteSeason; today: string; young: boolean }) {
  const now = holidayNow(season, today);
  const [place, setPlace] = useLocal(HOLIDAY_PLACE_KEY);
  const [draft, setDraft] = useState(place ?? '');
  if (!now) return null;
  const plan = holidayPlan(now.block, young);
  const links = runNearLinks(place ?? '');
  return (
    <Panel title={now.weekIndex === 0 ? `Holiday plan: starts ${formatShortDate(now.block.start)}` : `Holiday plan: week ${now.weekIndex} of ${plan.length}`} className="holiday-coach">
      <ol className="hc-weeks">
        {plan.map((w, i) => {
          const state = i + 1 === now.weekIndex ? 'now' : i + 1 < now.weekIndex ? 'done' : 'next';
          return (
            <li key={w.monday} className={`hc-week hc-${state}`} data-testid={`holiday-week-${i + 1}`}>
              <div className="hc-when small muted">Week of {formatShortDate(w.monday)}</div>
              <strong>{w.title}</strong>
              <div className="small">{w.target}</div>
              {state === 'now' || (now.weekIndex === 0 && i === 0) ? (
                <ul className="small">
                  {w.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ol>

      <h3 className="hc-h">Find a run near you</h3>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          setPlace(draft.trim() || null);
        }}
      >
        <input className="input" style={{ flex: 1, minWidth: 160 }} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Town or area, e.g. Setagaya, Tokyo" aria-label="Where are you staying?" maxLength={80} />
        <button className="btn" type="submit">
          Save
        </button>
      </form>
      <p className="tiny muted" style={{ margin: '4px 0 8px' }}>
        Saved on this phone only. Tasuki and your coach never see it. Leave it empty to search near where you are.
      </p>
      <div className="hc-links">
        {links.map((l) => (
          <a key={l.id} className="hc-link" href={l.url} target="_blank" rel="noopener noreferrer" data-testid={`run-near-${l.id}`}>
            <strong>{l.label} ↗</strong>
            <span className="small muted">{l.hint}</span>
          </a>
        ))}
      </div>
      <ul className="small hc-safety">
        {runSafety(young).map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </Panel>
  );
}
