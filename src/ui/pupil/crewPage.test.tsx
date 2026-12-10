// @vitest-environment jsdom
// Crew page on a fake cloud with the fictional demo squad: off until switched on, follow, cheer, nudge, mute.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { buildDemoData } from '../../demo/demoData';
import { emptySnapshot } from '../../store/Store';
import { ViewOnlyStore } from '../../store/memoryStore';
import { DEFAULT_CONFIG } from '../../engine/config';
import { deriveAll } from '../../engine/derive';
import { isoWeek } from '../../engine/dates';
import { makePublicPack, readPublicPack } from '../../cloud/publicPack';
import { DataProvider } from '../data/DataContext';
import { ToastProvider } from '../components/Toast';
import { AccountContext, type Account, type CheerRec, type CrewClaim, type CrewCloud, type NudgeRec } from '../cloud/account';
import type { CrewPrefs } from '../../engine/crew';
import { CrewPage } from './CrewPage';

const TODAY = '2026-11-19';
const snap = { ...emptySnapshot(), ...buildDemoData(TODAY), configs: [DEFAULT_CONFIG] };
const pub = readPublicPack(makePublicPack(snap, deriveAll(snap, TODAY, DEFAULT_CONFIG)));
const runners = [...pub.derived.athletes.values()].filter((d) => d.athlete.active);
const stateNow = (id: string) => pub.derived.athletes.get(id)!.streak.weeks.find((w) => w.week === isoWeek(TODAY))?.state;
const me = runners[0].athlete.id;
const openOne = runners.find((d) => d.athlete.id !== me && stateNow(d.athlete.id) === 'current')!;

function fakeCloud(open: boolean, claim: CrewClaim | null) {
  const state = { open, prefs: null as CrewPrefs | null, claim, cheers: [] as CheerRec[], nudges: [] as NudgeRec[], saves: 0 };
  const cloud: CrewCloud = {
    isOpen: async () => state.open,
    setOpen: async (on) => void (state.open = on),
    mine: async () => state.prefs,
    save: async (p) => void ((state.prefs = p), state.saves++),
    leave: async () => void ((state.prefs = null), (state.claim = null)),
    claim: async () => state.claim,
    setClaim: async (athleteId) => void (state.claim = { uid: 'u1', athleteId, approved: false }),
    cheersTo: async (ids) => state.cheers.filter((c) => ids.includes(c.to)),
    cheersFrom: async (id) => state.cheers.filter((c) => c.from === id),
    cheer: async (c) => void state.cheers.push({ ...c, id: `${c.from}_${c.perfId}` }),
    uncheer: async (id) => void (state.cheers = state.cheers.filter((c) => c.id !== id)),
    nudgesTo: async (id, week) => state.nudges.filter((n) => n.to === id && n.week === week),
    nudgesSent: async (week) => state.nudges.filter((n) => n.from === me && n.week === week),
    nudge: async (n) => void state.nudges.push({ ...n, id: `${n.from}_${n.to}_${n.week}` }),
    watchClaims: () => () => undefined,
    approve: async () => undefined,
    removeClaim: async () => undefined,
    recent: async () => ({ cheers: state.cheers, nudges: state.nudges }),
    removeCheer: async () => undefined,
    removeNudge: async () => undefined,
  };
  return { cloud, state };
}

const wrap = (cloud: CrewCloud) => {
  const account: Account = { email: 'pupil@harrowappi.jp', isOwner: false, viewer: true, coaches: [], saveCoaches: async () => undefined, pupilView: true, setPupilView: async () => undefined, signOut: async () => undefined, crew: cloud, crewOpen: true };
  return (
    <ToastProvider>
      <AccountContext.Provider value={account}>
        <DataProvider storeOverride={new ViewOnlyStore(pub.snapshot)} derivedOverride={pub.derived}>
          <CrewPage />
        </DataProvider>
      </AccountContext.Provider>
    </ToastProvider>
  );
};

describe('Crew page', () => {
  // The app's "today" is the real date in Japan: pin it to the demo's Thursday.
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
  });
  afterAll(() => vi.useRealTimers());
  it('says so when Crew is switched off', async () => {
    localStorage.setItem('tasuki.myCard', me);
    render(wrap(fakeCloud(false, null).cloud));
    await waitFor(() => expect(screen.getByText(/Crew is not open yet/)).toBeTruthy());
  });

  it('follows a runner; cheers and nudges wait for the coach to confirm the card', async () => {
    localStorage.setItem('tasuki.myCard', me);
    const { cloud, state } = fakeCloud(true, null);
    const { container } = render(wrap(cloud));
    await waitFor(() => expect(screen.getByText('Your crew')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Search runners by name'), { target: { value: openOne.athlete.givenName } });
    await act(async () => fireEvent.click(screen.getAllByText('+ Follow')[0]));
    expect(state.prefs?.follows).toContain(openOne.athlete.id);
    await waitFor(() => expect(container.querySelectorAll('.crew-row').length).toBe(2));
    expect(screen.queryByText('👉 Nudge')).toBeNull();
    await act(async () => fireEvent.click(screen.getByText('Ask my coach')));
    expect(state.claim).toMatchObject({ athleteId: me, approved: false });
    await waitFor(() => expect(screen.getByText(/Waiting for your coach/)).toBeTruthy());
  });

  it('once confirmed: nudge a runner whose week is open (presets only), once a week; mute hides them', async () => {
    localStorage.setItem('tasuki.myCard', me);
    const { cloud, state } = fakeCloud(true, { uid: 'u1', athleteId: me, approved: true });
    state.prefs = { follows: [openOne.athlete.id], muted: [], news: false, nudges: true };
    const { container } = render(wrap(cloud));
    await waitFor(() => expect(screen.getByText('👉 Nudge')).toBeTruthy());
    fireEvent.click(screen.getByText('👉 Nudge'));
    expect(container.querySelectorAll('.crew-presets .btn').length).toBe(3);
    expect(container.querySelector('.crew textarea, .crew input[type="text"]')).toBeNull(); // nowhere to type a message
    await act(async () => fireEvent.click(screen.getByText(/One run this week keeps your trail going/)));
    expect(state.nudges).toMatchObject([{ from: me, to: openOne.athlete.id, kind: 'one-run', week: isoWeek(TODAY) }]);
    await waitFor(() => expect(screen.getByText(/nudged$/)).toBeTruthy());
    expect(screen.queryByText('👉 Nudge')).toBeNull();
    await act(async () => fireEvent.click(container.querySelectorAll<HTMLButtonElement>('.crew-row:not(.crew-me) button[aria-label^="Mute"]')[0]));
    expect(state.prefs).toMatchObject({ follows: [], muted: [openOne.athlete.id] });
    await waitFor(() => expect(screen.getByText('Unmute')).toBeTruthy());
  });

  it('Bonkers Feats: a silly title, the feat in Crew news, a 🎉 congrats, and a cartoon on the other phone', async () => {
    const legend = runners.find((d) => d.athlete.id !== me && (d.feats ?? []).some((f) => f.date <= TODAY && f.date >= '2026-11-06'))!;
    cleanup();
    expect(legend).toBeTruthy();
    localStorage.setItem('tasuki.myCard', me);
    const { cloud, state } = fakeCloud(true, { uid: 'u1', athleteId: me, approved: true });
    state.prefs = { follows: [legend.athlete.id], muted: [], news: false, nudges: true };
    // Someone already sent me a congrats: it plays first.
    state.cheers.push({ id: `${legend.athlete.id}_px`, from: legend.athlete.id, to: me, perfId: 'px', kind: 'congrats', date: TODAY });
    const { container, unmount } = render(wrap(cloud));
    await waitFor(() => expect(screen.getByTestId('congrats-popup')).toBeTruthy());
    expect(screen.getByTestId('congrats-popup').textContent).toMatch(/sent you a congrats!/);
    expect(container.querySelector('.cg-svg')).toBeTruthy();
    fireEvent.click(screen.getByTestId('congrats-next'));
    await waitFor(() => expect(screen.queryByTestId('congrats-popup')).toBeNull());
    expect(screen.getByTestId('epic-title').textContent).toMatch(/ the [A-Z]/);
    const item = [...container.querySelectorAll('.crew-item')].find((li) => / the .+ since September\.| the .+ in ONE session/.test(li.textContent ?? ''))!;
    expect(item.querySelector('.crew-quip')).toBeTruthy();
    await act(async () => fireEvent.click(item.querySelector<HTMLButtonElement>('button[aria-label^="Congrats"]')!));
    expect(state.cheers.find((c) => c.from === me)).toMatchObject({ to: legend.athlete.id, kind: 'congrats', perfId: expect.stringContaining('~') });
    unmount();
    // Seen once, not shown again.
    render(wrap(cloud));
    await waitFor(() => expect(screen.getByText('Your crew')).toBeTruthy());
    expect(screen.queryByTestId('congrats-popup')).toBeNull();
  });
});
