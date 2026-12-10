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
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByTestId('tutorial-next'));
    await waitFor(() => expect(screen.getByText(/Today's card:/)).toBeTruthy());
    expect(document.body.textContent).toMatch(/Spring Trail Readiness/);
    expect(document.body.textContent).not.toMatch(/cooled|stop: /);
    expect(screen.getByTestId('trail-craft')).toBeTruthy();
    fireEvent.click(screen.getByTestId('read-workout'));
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

  it('runs a guided session in Play Mode and logs it in two taps', async () => {
    const s = snap();
    const me = s.athletes.find((a) => a.active && a.yearGroup !== 'Staff')!;
    localStorage.setItem(MY_CARD_KEY, me.id);
    localStorage.setItem('tasuki.train.tutorial', '1');
    render(wrap(<TrainPage />, s));
    await waitFor(() => expect(screen.getByTestId('start-workout')).toBeTruthy());
    fireEvent.click(screen.getByTestId('start-workout'));
    await waitFor(() => expect(screen.getByTestId('play-setup')).toBeTruthy());
    expect(document.body.textContent).toMatch(/Staff present · Safety clip on/);
    fireEvent.click(screen.getByTestId('partner-mode'));
    fireEvent.click(screen.getByTestId('play-start'));
    await waitFor(() => expect(screen.getByTestId('play-run')).toBeTruthy());
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByTestId('play-next'));
    expect(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('tasuki.play.') && k !== 'tasuki.play.mode')!)).toMatch(/"i":4/);
    fireEvent.click(screen.getByText('Finish early and log'));
    await waitFor(() => expect(screen.getByTestId('play-done')).toBeTruthy());
    fireEvent.click(screen.getByText('Working'));
    fireEvent.click(screen.getByTestId('play-log'));
    await waitFor(() => expect(screen.getByTestId('send-log')).toBeTruthy());
    fireEvent.click(screen.getByTestId('send-log'));
    await waitFor(() => expect(document.body.textContent).toMatch(/Logged!/));
    const saved = (await store.loadAll()).performances.filter((p) => p.athleteId === me.id && p.kind === 'gym_session' && p.effort === 6);
    expect(saved.length).toBeGreaterThanOrEqual(1);
  });

  it('logs a run from a watch file: only the summary is saved', async () => {
    const s = snap();
    const me = s.athletes.find((a) => a.active && a.yearGroup !== 'Staff')!;
    localStorage.setItem(MY_CARD_KEY, me.id);
    localStorage.setItem('tasuki.train.tutorial', '1');
    render(wrap(<TrainPage />, s));
    await waitFor(() => expect(screen.getByTestId('run-tab-file')).toBeTruthy());
    fireEvent.click(screen.getByTestId('run-tab-file'));
    const t0 = Date.now() - 2 * 86400000;
    const pts = Array.from({ length: 241 }, (_, i) => `<trkpt lat="${(40 + (i * 15) / 111195).toFixed(7)}" lon="140.9"><ele>${400 + i * 0.5}</ele><time>${new Date(t0 + i * 5000).toISOString()}</time></trkpt>`).join('');
    const file = new File([`<?xml version="1.0"?><gpx><trk><type>running</type><trkseg>${pts}</trkseg></trk></gpx>`], 'Morning_Run.gpx', { type: 'application/gpx+xml' });
    fireEvent.change(screen.getByTestId('run-file'), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByTestId('pick-run')).toBeTruthy());
    expect(document.body.textContent).toMatch(/3\.60 km/);
    fireEvent.click(screen.getByTestId('pick-run'));
    await waitFor(() => expect(document.body.textContent).toMatch(/never your route/));
    fireEvent.click(screen.getByText('5–6 somewhat hard'));
    fireEvent.click(screen.getAllByText('No').at(-1)!);
    fireEvent.click(screen.getByTestId('send-log'));
    await waitFor(() => expect(document.body.textContent).toMatch(/Logged!/));
    const run = (await store.loadAll()).performances.find((p) => p.athleteId === me.id && p.gym?.card === 'R');
    expect(run?.gym).toMatchObject({ km: 3.6, minutes: 20, file: 'gpx' });
    expect(run?.gym?.climbM).toBeGreaterThan(100);
    expect(JSON.stringify(run)).not.toMatch(/140\.9|lat/);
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
