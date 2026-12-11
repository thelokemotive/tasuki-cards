// @vitest-environment jsdom
// One-way pupil feedback: the feel and note ride along with a logged session, the field-test box sends app
// reports, and nothing is sent in the coach's preview.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DataSnapshot } from '../../types';
import { buildDemoData } from '../../demo/demoData';
import { emptySnapshot } from '../../store/Store';
import { MemoryStore } from '../../store/memoryStore';
import { DEFAULT_CONFIG } from '../../engine/config';
import { DataProvider, useData } from '../data/DataContext';
import { ToastProvider } from '../components/Toast';
import { AccountContext, type Account } from '../cloud/account';
import { TrainPage } from '../pupil/train/TrainPage';
import { MY_CARD_KEY } from '../pupil/local';
import { NOTE_MAX } from '../../engine/feedback';

function snap(): DataSnapshot {
  return { ...emptySnapshot(), ...buildDemoData('2026-11-13'), configs: [DEFAULT_CONFIG] };
}
function AsOf({ children }: { children: React.ReactNode }) {
  const { setAsOf, asOf, ready } = useData();
  useEffect(() => setAsOf('2027-01-12'), [setAsOf]);
  return ready && asOf === '2027-01-12' ? <>{children}</> : null;
}
function pupilAccount(preview = false) {
  const feedback = { submit: vi.fn(async () => undefined), watchAll: vi.fn(() => () => undefined), remove: vi.fn(async () => undefined) };
  const train = { submit: vi.fn(async () => undefined), mine: vi.fn(async () => []), dispatch: vi.fn(async () => null) };
  const account = { email: 'p@harrowappi.jp', isOwner: false, viewer: true, preview, coaches: [], pupilView: true, train, feedback } as unknown as Account;
  return { account, feedback, train };
}
function wrap(account: Account, s: DataSnapshot) {
  return (
    <ToastProvider>
      <AccountContext.Provider value={account}>
        <DataProvider storeOverride={new MemoryStore(s)}>
          <AsOf>
            <TrainPage />
          </AsOf>
        </DataProvider>
      </AccountContext.Provider>
    </ToastProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('tasuki.train.tutorial', '1');
});
afterEach(cleanup);

describe('pupil feedback', () => {
  it('sends the feel and a capped note with a logged session, after the log itself', async () => {
    const s = snap();
    const me = s.athletes.find((a) => a.active && a.yearGroup !== 'Staff')!;
    localStorage.setItem(MY_CARD_KEY, me.id);
    const { account, feedback, train } = pupilAccount();
    render(wrap(account, s));
    await waitFor(() => expect(screen.getByTestId('read-workout')).toBeTruthy());
    fireEvent.click(screen.getByTestId('read-workout'));
    await waitFor(() => expect(screen.getByTestId('workout-done')).toBeTruthy());
    fireEvent.click(screen.getByTestId('workout-done'));
    fireEvent.click(screen.getByText('5–6 somewhat hard'));
    fireEvent.click(screen.getAllByText('No').at(-1)!);
    fireEvent.click(screen.getByText('Tough'));
    const box = screen.getByLabelText('Note about this workout (optional)') as HTMLTextAreaElement;
    expect(box.maxLength).toBe(NOTE_MAX);
    fireEvent.change(box, { target: { value: 'Rest between lunges felt short' } });
    expect(document.body.textContent).toMatch(/Not checked live/);
    fireEvent.click(screen.getByTestId('send-log'));
    await waitFor(() => expect(feedback.submit).toHaveBeenCalledTimes(1));
    expect(train.submit).toHaveBeenCalledTimes(1);
    const sent = (feedback.submit.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(sent).toMatchObject({ kind: 'workout', athleteId: me.id, feel: 'tough', hurt: false, note: 'Rest between lunges felt short' });
    expect(typeof sent.device).toBe('string');
    expect(JSON.stringify(sent)).not.toMatch(/lat|lon|place|town/i);
  });

  it('no feel and no note: no feedback is sent', async () => {
    const s = snap();
    localStorage.setItem(MY_CARD_KEY, s.athletes.find((a) => a.active && a.yearGroup !== 'Staff')!.id);
    const { account, feedback, train } = pupilAccount();
    render(wrap(account, s));
    await waitFor(() => expect(screen.getByTestId('read-workout')).toBeTruthy());
    fireEvent.click(screen.getByTestId('read-workout'));
    await waitFor(() => expect(screen.getByTestId('workout-done')).toBeTruthy());
    fireEvent.click(screen.getByTestId('workout-done'));
    fireEvent.click(screen.getByText('5–6 somewhat hard'));
    fireEvent.click(screen.getAllByText('No').at(-1)!);
    fireEvent.click(screen.getByTestId('send-log'));
    await waitFor(() => expect(train.submit).toHaveBeenCalledTimes(1));
    expect(feedback.submit).not.toHaveBeenCalled();
  });

  it('the v1 field-test box sends an app report; the preview sends nothing', async () => {
    const s = snap();
    localStorage.setItem(MY_CARD_KEY, s.athletes.find((a) => a.active && a.yearGroup !== 'Staff')!.id);
    for (const preview of [false, true]) {
      const { account, feedback } = pupilAccount(preview);
      render(wrap(account, s));
      await waitFor(() => expect(screen.getByTestId('field-test-open')).toBeTruthy());
      fireEvent.click(screen.getByTestId('field-test-open'));
      fireEvent.click(screen.getByText('Music / chime'));
      fireEvent.change(screen.getByPlaceholderText(/Chime stopped my Spotify/), { target: { value: 'Chime paused Apple Music' } });
      fireEvent.click(screen.getByTestId('field-test-send'));
      if (preview) {
        await waitFor(() => expect(document.body.textContent).toMatch(/Preview: nothing is sent/));
        expect(feedback.submit).not.toHaveBeenCalled();
      } else {
        await waitFor(() => expect(feedback.submit).toHaveBeenCalledTimes(1));
        expect((feedback.submit.mock.calls[0] as unknown[])[0]).toMatchObject({ kind: 'app', category: 'music_chime', broken: 'Chime paused Apple Music' });
      }
      cleanup();
    }
  });
});
