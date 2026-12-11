// Squad email list: match the school's pasted email list to the roster by name, then build a "; "-separated line
// for Outlook (BCC). Emails are coach-only: kept on the athlete as `email`, never published or printed.
import type { Athlete } from '../types';
import type { Config } from './config';
import { matchName } from './names';

export interface EmailEntry {
  email: string;
  /** The name written with it, or one made from the address (aiko.testfield → aiko testfield). */
  name: string;
}

const EMAIL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

/** Reads an Outlook/Teams/Excel paste: "Testfield, Aiko <a.t@x.jp>; …", one address a line, or "Name<TAB>email". */
export function parseEmailList(text: string): EmailEntry[] {
  const out: EmailEntry[] = [];
  const seen = new Set<string>();
  // Split on ";" or new lines, but not on the comma inside "Family, Given".
  for (const chunk of text.split(/[;\n\r]+/)) {
    const m = chunk.match(EMAIL);
    if (!m) continue;
    const email = m[0].toLowerCase();
    if (seen.has(email)) continue;
    seen.add(email);
    const fromAddress = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\d+/g, '').trim();
    let name: string;
    if (chunk.includes('\t')) {
      // A table row (REACH, Excel): take only the "Family, Given" cell. Dates of birth, phone numbers and the
      // rest of the row are never read or kept.
      const cell = chunk.split('\t').map((c) => c.replace(/\*+/g, '').trim()).find((c) => /^[^\d@,]+,\s*[^\d@,]+$/.test(c));
      name = cell ?? fromAddress;
    } else {
      name = chunk.replace(m[0], ' ').replace(/[<>"()[\]*]/g, ' ').replace(/\s+/g, ' ').trim().replace(/,$/, '');
      if (!name || /\d/.test(name)) name = fromAddress;
    }
    out.push({ email, name });
  }
  return out;
}

export interface EmailMatch {
  matched: { athleteId: string; email: string; name: string }[];
  /** Names that were close but not certain, or matched a runner twice: the coach adds these by hand. */
  unsure: EmailEntry[];
  /** Not on the roster at all (most of the school). */
  unmatchedCount: number;
}

/** Confident name matches only; a runner matched by two addresses is left for the coach. */
export function matchEmails(entries: EmailEntry[], roster: Athlete[], config: Config): EmailMatch {
  const hits = new Map<string, { athleteId: string; email: string; name: string }[]>();
  const unsure: EmailEntry[] = [];
  let unmatchedCount = 0;
  for (const e of entries) {
    const m = matchName(e.name, roster, config);
    if (m.athleteId) hits.set(m.athleteId, [...(hits.get(m.athleteId) ?? []), { athleteId: m.athleteId, ...e }]);
    else if (m.candidates.length) unsure.push(e);
    else unmatchedCount++;
  }
  const matched: EmailMatch['matched'] = [];
  for (const xs of hits.values()) {
    if (xs.length === 1) matched.push(xs[0]);
    else unsure.push(...xs.map(({ email, name }) => ({ email, name })));
  }
  return { matched, unsure, unmatchedCount };
}

/** The address to use for a runner: the saved one, else the school sign-in their logs came from. */
export function athleteEmail(a: Athlete): string | undefined {
  return a.email ?? a.schoolAccounts?.find((k) => k.includes('@'));
}

/** Ready to paste into Outlook's BCC box. */
export function outlookLine(emails: (string | undefined)[]): string {
  return [...new Set(emails.filter((e): e is string => !!e))].join('; ');
}
