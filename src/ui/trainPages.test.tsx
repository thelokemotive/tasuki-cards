// @vitest-environment jsdom
// Winter Coach pages render with real (fictional demo) data: the pupil's Train page (tutorial, check-in,
// today's card, the workout, logging) and the gym desk.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useEffect } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DataSnapshot, Performance } from '../types';
import { buildDemoData } from '../demo/demoData';
import { emptySnapshot } from '../store/Store';
import { MemoryStore } from '../store/memoryStore';
import { DEFAULT_CONFIG } from '../engine/config';
import { DataProvider, useData } from './data/DataContext';
import { ToastProvider } from './components/Toast';
import { TrainPage } from './pupil/train/TrainPage';
import { GymDeskPage } from './pages/GymDeskPage';
import { MY_CARD_KEY } from './pupil/local';

function snap(): DataSnapshot {
  const demo = buildDemoData('2026-11-13');
  const s: DataSnapshot = { ...emptySnapshot(), ...demo, configs: [DEFAULT_CONFIG] };
  const id = s.athletes.find((a) => a.active && a.yearGroup !== 'Staff')!.id;
  const gym: Performance = { id: 'g1', athleteId: id, date: '2027-01-11', kind: 'gym_session', gym: { card: 'E', tier: 2, hurt: false, holiday: false, workout: 'E-pyramid', minutes: 30 }, effort: 6, verified: true, source: 'app', rawInput: '', history: [] };
  return { ...s, performances: [...s.performances, gym] };
}

let store: MemoryStore;
function AsOf({ date, children }: { date: string; children: React.ReactNode }) {
  const { setAsOf, asOf, ready } = useData();
  useEffect(() => setAsOf(date), [date, setAsOf]);
  return ready && asOf === date ? <>{children}</> : null;
}
function wrap(ui: React.ReactNode, s = snap()) {
  store = new MemoryStore(s);
  return (
    <ToastProvider>
      <DataProvider storeOverride={store}>
        <AsOf date="2027-01-12">{ui}</AsOf>
      </DataProvider>
    </ToastProvider>
  );
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('Train (Winter Coach)', () => {
  it('shows the tutorial, today’s card, the workout and logs a session', async () => {
    const s = snap();
    const me = s.athletes.find((a) => a.active && a.yearGroup !== 'Staff')!;
    localStorage.setItem(MY_CARD_KEY, me.id);
    render(wrap(<TrainPage />, s));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'How Train works' })).toBeTruthy());
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByTestId('tutorial-next'));
    await waitFor(() => expect(screen.getByText(/Today's card:/)).toBeTruthy());
    expect(document.body.textContent).toMatch(/Your Winter Form/);
    expect(document.body.textContent).toMatch(/Keep it up:/);
    fireEvent.click(screen.getByTestId('start-workout'));
    await waitFor(() => expect(screen.getByTestId('workout-view')).toBeTruthy());
    expect(document.body.textContent).toMatch(/please ask a member of staff/i);
    fireEvent.click(screen.getByTestId('workout-done'));
    fireEvent.click(screen.getByText('5–6 somewhat hard'));
    fireEvent.click(screen.getAllByText('No').at(-1)!);
    fireEvent.click(screen.getByTestId('send-log'));
    await waitFor(() => expect(document.body.textContent).toMatch(/Logged!/));
    const saved = (await store.loadAll()).performances.filter((p) => p.athleteId === me.id && p.kind === 'gym_session');
    expect(saved).toHaveLength(2);
  });
});

describe('Gym desk', () => {
  it('credits a card to the runners picked', async () => {
    render(wrap(<GymDeskPage />));
    await waitFor(() => expect(screen.getByText(/1 · Who did it/)).toBeTruthy());
    const boxes = screen.getAllByRole('checkbox').slice(0, 2);
    boxes.forEach((b) => fireEvent.click(b));
    fireEvent.click(screen.getByTestId('desk-credit'));
    await waitFor(async () => expect((await store.loadAll()).performances.filter((p) => p.source === 'coach' && p.kind === 'gym_session')).toHaveLength(2));
  });
});
