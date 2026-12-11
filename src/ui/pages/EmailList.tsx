// Roster → Email list: paste the school's email list once, matched to the roster by name; then tick runners and
// copy a "; " line for Outlook. Coach-only (emails are never published).
import { useState } from 'react';
import type { Athlete } from '../../types';
import { useData } from '../data/DataContext';
import { useToast } from '../components/Toast';
import { Panel } from '../components/common';
import { matchEmails, parseEmailList, type EmailMatch } from '../../engine/emails';
import { fullName } from '../../engine/display';

export function EmailImport({ onClose }: { onClose: () => void }) {
  const { snapshot, config, commit } = useData();
  const toast = useToast();
  const [text, setText] = useState('');
  const [result, setResult] = useState<EmailMatch | null>(null);
  const byId = new Map(snapshot.athletes.map((a) => [a.id, a]));
  const changed = result?.matched.filter((m) => byId.get(m.athleteId)?.email !== m.email) ?? [];
  return (
    <Panel title="Email list: match the school's addresses">
      <p className="small" style={{ marginTop: 0 }}>
        Paste the school&rsquo;s email list (from Outlook, Teams or a spreadsheet: names with addresses, or addresses like aiko.testfield@…). Runners are matched by name; everyone else is ignored. Nothing is saved until you press Save.
      </p>
      <textarea className="input" rows={5} style={{ width: '100%' }} value={text} onChange={(e) => setText(e.target.value)} aria-label="Paste email addresses" data-testid="email-paste" />
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={onClose}>
          Close
        </button>
        <button className="btn btn-primary" disabled={!text.trim()} onClick={() => setResult(matchEmails(parseEmailList(text), snapshot.athletes, config))} data-testid="email-match">
          Match
        </button>
      </div>
      {result && (
        <div style={{ marginTop: 10 }}>
          <p>
            <strong>{result.matched.length}</strong> runners matched ({changed.length} new or changed). {result.unmatchedCount} addresses aren&rsquo;t on the roster.
          </p>
          {result.unsure.length > 0 && (
            <p className="small">
              Not sure, so not added (add these by hand in Edit): {result.unsure.map((u) => `${u.name} <${u.email}>`).join('; ')}
            </p>
          )}
          <button
            className="btn btn-accent"
            disabled={!changed.length}
            data-testid="email-save"
            onClick={async () => {
              const put: Athlete[] = changed.map((m) => ({ ...byId.get(m.athleteId)!, email: m.email }));
              await commit({ put: { athletes: put } });
              toast(`Saved ${put.length} email addresses.`, 'ok');
              onClose();
            }}
          >
            Save {changed.length} addresses
          </button>
          <details className="small" style={{ marginTop: 6 }}>
            <summary>See the matches</summary>
            {result.matched.map((m) => (
              <div key={m.athleteId}>
                {fullName(byId.get(m.athleteId)!)} ← {m.email}
              </div>
            ))}
          </details>
        </div>
      )}
    </Panel>
  );
}
