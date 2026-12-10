// @vitest-environment jsdom
// Holiday Coach panel: shown around a break only, the place stays in this phone's storage, links follow it.
import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { WHITE_DEFAULTS } from '../../../engine/config';
import { HolidayCoach, HOLIDAY_PLACE_KEY } from './HolidayCoach';

const season = WHITE_DEFAULTS.season;

describe('HolidayCoach', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('is hidden in term', () => {
    const { container } = render(<HolidayCoach season={season} today="2027-01-20" young={false} />);
    expect(container.textContent).toBe('');
  });

  it('shows the four Christmas weeks, this week highlighted, and saves the place on the phone only', () => {
    render(<HolidayCoach season={season} today="2026-12-22" young={true} />);
    expect(screen.getByText('Holiday plan: week 2 of 4')).toBeTruthy();
    expect(screen.getByTestId('holiday-week-2').className).toContain('hc-now');
    expect(screen.getByText(/Run with a parent or another adult/)).toBeTruthy();
    expect(screen.getByTestId('run-near-parkrun').getAttribute('href')).toContain('near%20me');
    fireEvent.change(screen.getByLabelText('Where are you staying?'), { target: { value: 'Busan' } });
    fireEvent.click(screen.getByText('Save'));
    expect(localStorage.getItem(HOLIDAY_PLACE_KEY)).toBe('Busan');
    expect(screen.getByTestId('run-near-parkrun').getAttribute('href')).toContain('near%20Busan');
  });
});
