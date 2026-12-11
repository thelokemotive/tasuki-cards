// Squad email list: parsing pastes, confident matching only, the Outlook line.
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from './config';
import type { Athlete } from '../types';
import { athleteEmail, matchEmails, outlookLine, parseEmailList } from './emails';

const ath = (id: string, givenName: string, familyName: string, extra: Partial<Athlete> = {}): Athlete =>
  ({ id, givenName, familyName, preferredName: givenName, aliases: [], sex: 'F', yearGroup: 'Y9', displayMode: 'full', absoluteBoardOptOut: false, active: true, avatar: {} as Athlete['avatar'], ...extra }) as Athlete;
const roster = [ath('a1', 'Aiko', 'Testfield'), ath('a2', 'Ben', 'Sampleton'), ath('a3', 'Chika', 'Moriyama')];

describe('parseEmailList', () => {
  it('reads Outlook "Family, Given <email>;" lists, bare lines and tab rows, without duplicates', () => {
    const e = parseEmailList('Testfield, Aiko <Aiko.T@harrowappi.jp>; "Sampleton, Ben" <ben.s@harrowappi.jp>\nchika.moriyama@harrowappi.jp\nZed Other\tzed@harrowappi.jp\naiko.t@harrowappi.jp');
    expect(e).toEqual([
      { email: 'aiko.t@harrowappi.jp', name: 'Testfield, Aiko' },
      { email: 'ben.s@harrowappi.jp', name: 'Sampleton, Ben' },
      { email: 'chika.moriyama@harrowappi.jp', name: 'chika moriyama' },
      { email: 'zed@harrowappi.jp', name: 'zed' },
    ]);
  });
});

describe('school system table rows (fictional pupil)', () => {
  it('takes only the "Family, Given" cell and the email; never the date of birth or phone', () => {
    const row = 'Attending event\t***Testfield, ***Aiko\t01/01/2013\taiko.testfield99@example.jp\t+810000000000\t10/12/2026 22:21\tHouseA\t9 Shell\t';
    const [e] = parseEmailList(row + '\nNo\tNo');
    expect(e).toEqual({ email: 'aiko.testfield99@example.jp', name: 'Testfield, Aiko' });
    expect(JSON.stringify(parseEmailList(row))).not.toMatch(/2013|8100/);
  });
});

describe('matchEmails', () => {
  it('matches runners by name, counts the rest of the school, and never guesses', () => {
    const m = matchEmails(parseEmailList('Testfield, Aiko <a.t@x.jp>; Sampleton, Ben <b.s@x.jp>; chika.moriyama@x.jp; Someone, Else <s.e@x.jp>'), roster, DEFAULT_CONFIG);
    expect(m.matched.map((x) => [x.athleteId, x.email]).sort()).toEqual([['a1', 'a.t@x.jp'], ['a2', 'b.s@x.jp'], ['a3', 'chika.moriyama@x.jp']]);
    expect(m.unmatchedCount + m.unsure.length).toBe(1);
  });

  it('two addresses for one runner are left for the coach', () => {
    const m = matchEmails(parseEmailList('Testfield, Aiko <a.t@x.jp>; Aiko Testfield <aiko2@x.jp>'), roster, DEFAULT_CONFIG);
    expect(m.matched).toHaveLength(0);
    expect(m.unsure).toHaveLength(2);
  });
});

describe('outlook line', () => {
  it('joins with "; " and falls back to the sign-in address', () => {
    const a = ath('a4', 'Dan', 'Exampleson', { schoolAccounts: ['uid:xyz', 'dan.e@x.jp'] });
    expect(athleteEmail(a)).toBe('dan.e@x.jp');
    expect(outlookLine(['a@x.jp', undefined, 'b@x.jp', 'a@x.jp'])).toBe('a@x.jp; b@x.jp');
  });
});
