// @vitest-environment jsdom
// The treadmill form works out the whole climb from the console's calories, and the coach's calibration is used.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { emptySnapshot } from '../store/Store';
import { MemoryStore } from '../store/memoryStore';
import { DEFAULT_CONFIG } from '../engine/config';
import { climbFromKcal } from '../engine/treadmill/kcal';
import { DataProvider } from './data/DataContext';
import { ToastProvider } from './components/Toast';
import { TreadmillForm, type TreadmillEntry } from './treadmill/TreadmillForm';

afterEach(cleanup);

function renderForm(config = DEFAULT_CONFIG) {
  const sent: TreadmillEntry[] = [];
  render(
    <ToastProvider>
      <DataProvider storeOverride={new MemoryStore({ ...emptySnapshot(), configs: [config] })}>
        <TreadmillForm submitLabel="Send" onSubmit={async (e) => void sent.push(e)} />
      </DataProvider>
    </ToastProvider>,
  );
  return sent;
}
const type = (label: RegExp, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } });

describe('Treadmill climb from calories', () => {
  it('shows the climb and sends the session-average incline', async () => {
    const sent = renderForm();
    await waitFor(() => expect(screen.getByLabelText(/^Calories/)).toBeTruthy());
    type(/^Distance/, '3.000');
    type(/^Time/, '30:00');
    expect(screen.queryByTestId('kcal-climb')).toBeNull();
    type(/^Calories/, '300');
    const est = climbFromKcal({ kcal: 300, distanceKm: 3, timeSec: 1800 });
    expect(est.climbM).toBeGreaterThan(100);
    await waitFor(() => expect(screen.getByTestId('kcal-climb').textContent).toContain(`About ${est.climbM} m climbed`));
    fireEvent.click(screen.getByRole('radio', { name: 'Mostly walked' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Steady' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const walked = climbFromKcal({ kcal: 300, distanceKm: 3, timeSec: 1800, gait: 'walk' });
    expect(sent[0].values).toMatchObject({ kcal: 300, inclineFrom: 'kcal', inclinePct: walked.gradePct });
  });

  it('uses the coach’s calibration', async () => {
    renderForm({ ...DEFAULT_CONFIG, treadmill: { ...DEFAULT_CONFIG.treadmill, kcal: { kg: 60, gross: true, climbFactor: 1, calibratedOn: '2026-12-01' } } });
    await waitFor(() => expect(screen.getByLabelText(/^Calories/)).toBeTruthy());
    type(/^Distance/, '3.000');
    type(/^Time/, '30:00');
    type(/^Calories/, '300');
    const est = climbFromKcal({ kcal: 300, distanceKm: 3, timeSec: 1800, model: { kg: 60, gross: true, climbFactor: 1 } });
    await waitFor(() => expect(screen.getByTestId('kcal-climb').textContent).toContain(`About ${est.climbM} m climbed`));
  });
});
