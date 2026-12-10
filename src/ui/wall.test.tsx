// @vitest-environment jsdom
// The gym wall shows only the squad's shared kilometres, the story, a timer and the dispatch: never a name.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { buildDemoData } from '../demo/demoData';
import { emptySnapshot } from '../store/Store';
import { MemoryStore } from '../store/memoryStore';
import { DEFAULT_CONFIG } from '../engine/config';
import { displayName, fullName } from '../engine/display';
import { DataProvider } from './data/DataContext';
import { ToastProvider } from './components/Toast';
import { intervalAt, WALL_PRESETS, WallPage } from './pages/WallPage';

afterEach(cleanup);

describe('Gym wall', () => {
  it('counts intervals without drifting', () => {
    const p = WALL_PRESETS[0];
    expect(intervalAt(p, 0)).toEqual({ round: 1, phase: 'work', left: 40 });
    expect(intervalAt(p, 39.5)).toEqual({ round: 1, phase: 'work', left: 1 });
    expect(intervalAt(p, 40)).toEqual({ round: 1, phase: 'rest', left: 20 });
    expect(intervalAt(p, 60)).toEqual({ round: 2, phase: 'work', left: 40 });
    expect(intervalAt(p, 8 * 60 - 20).phase).toBe('done');
  });

  it('shows the squad, the chapter and a timer, and no names', async () => {
    const demo = buildDemoData('2027-01-12');
    const s = { ...emptySnapshot(), ...demo, configs: [DEFAULT_CONFIG] };
    render(
      <ToastProvider>
        <DataProvider storeOverride={new MemoryStore(s)}>
          <WallPage />
        </DataProvider>
      </ToastProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('wall')).toBeTruthy());
    const text = document.body.textContent ?? '';
    expect(text).toMatch(/the whole squad, together/);
    expect(text).toMatch(/Leg \d+:/);
    for (const a of s.athletes) {
      expect(text).not.toContain(fullName(a));
      if (displayName(a).length > 4) expect(text).not.toContain(displayName(a));
    }
    expect(text).not.toMatch(/frost|❄|freeze/i);
    fireEvent.click(screen.getByTestId('wall-go'));
    await waitFor(() => expect(document.body.textContent).toMatch(/Go · round 1 of 8/));
  });
});
