import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Anomaly } from '../api/types';
import { FlaggedPeriod, PeriodDates, periodNote } from './FlaggedPeriod';
import { ThresholdBar } from './ThresholdBar';

/** The run at Los Angeles-Long Beach of Sep 7 to 8, 2026, from the published snapshot. */
const run: Anomaly = {
  port: 'Los Angeles-Long Beach',
  key: 'Los Angeles-Long Beach',
  date: '2026-09-07',
  end_date: '2026-09-08',
  peak_date: '2026-09-08',
  days: 2,
  kind: 'queue_above_95th_percentile',
  score: 2.0,
  observed: 19.6,
  expected: 18.5,
  explanation: 'ships waiting reached 19.6, above the 95th percentile of the previous 365 days (18.5)',
  event: null,
};

const inRouter = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>).container;

describe('PeriodDates', () => {
  it.each([
    ['2026-09-27', '2026-09-27', 'Sep 27, 2026'],
    ['2026-09-28', '2026-09-29', 'Sep 28 to 29, 2026'],
    ['2026-08-31', '2026-09-01', 'Aug 31 to Sep 1, 2026'],
    ['2025-12-31', '2026-01-02', 'Dec 31, 2025 to Jan 2, 2026'],
  ])('%s to %s', (date, end, text) => {
    expect(render(<PeriodDates period={{ date, end_date: end }} />).container).toHaveTextContent(new RegExp(`^${text}$`));
  });
});

describe('periodNote', () => {
  it('gives the length, and the peak day where there is one to tell apart', () => {
    expect(periodNote(run)).toBe('2 days, peak on Sep 8');
    expect(periodNote({ days: 1, peak_date: '2026-09-07' })).toBe('1 day');
    expect(periodNote({ days: 4, peak_date: null })).toBe('4 days');
  });
});

describe('ThresholdBar', () => {
  const widths = (peak: number | null, threshold: number | null) => {
    const { container, unmount } = render(<ThresholdBar peak={peak} threshold={threshold} />);
    const found = [...container.querySelectorAll<HTMLElement>('.threshold-bar > span')].map((s) => s.style.width || s.style.left);
    unmount();
    return found;
  };
  it('puts every threshold at the same place and fills up at 2.5 times', () => {
    expect(widths(20, 10)).toEqual(['80%', '40%']);
    expect(widths(500, 100)).toEqual(['100%', '40%']);
  });
  it('draws no bar without a threshold', () => {
    expect(widths(20, 0)).toEqual([]);
    expect(widths(20, null)).toEqual([]);
    expect(widths(null, 10)).toEqual([]);
  });
});

describe('FlaggedPeriod', () => {
  it('writes both figures beside the bar, and says what is only seen by absence', () => {
    const block = inRouter(<FlaggedPeriod period={run} to="/ports/los-angeles-long-beach" />);
    expect(screen.getByRole('link', { name: 'Los Angeles-Long Beach' })).toHaveAttribute('href', '/ports/los-angeles-long-beach');
    expect(block).toHaveTextContent('Sep 7 to 8, 2026, 2 days');
    expect(block).toHaveTextContent('19.6 waiting at the peak, Sep 8');
    expect(block).toHaveTextContent('threshold 18.5');
    expect(block).toHaveTextContent('No listed event');
  });

  it('leads with the dates on a page about one port', () => {
    const block = inRouter(<FlaggedPeriod period={{ ...run, event: 'Port closure for fog' }} lead="dates" />);
    expect(block).toHaveTextContent(/^Sep 7 to 8, 20262 days/);
    expect(block).not.toHaveTextContent('Los Angeles');
    expect(block).toHaveTextContent('Coincides with Port closure for fog');
  });

  it('gives the sentence of a kind that has no threshold, not a peak and a threshold', () => {
    const drop = { ...run, kind: 'berth_activity_drop', explanation: 'unusually few ships at berth' };
    const block = inRouter(<FlaggedPeriod period={drop} />);
    expect(block).toHaveTextContent('Unusually few ships at berth.');
    expect(block).not.toHaveTextContent(/threshold|peak|19\.6/);
    expect(block.querySelector('.threshold-bar')).toBeNull();
  });

  it('gives a dash with its reason for a figure that is not recorded, never 0', () => {
    const block = inRouter(<FlaggedPeriod period={{ ...run, expected: null as unknown as number, peak_date: null }} />);
    expect(block).toHaveTextContent('Threshold not recorded');
    expect(block).not.toHaveTextContent('threshold 0');
    expect(block).toHaveTextContent('19.6 waiting at the peak');
  });
});
