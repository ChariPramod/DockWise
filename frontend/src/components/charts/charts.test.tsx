import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { ForecastAvailable, QueuePoint, QueueResponse, ValidationPoint } from '../../api/types';
import { freshness, queueResponse } from '../../test/fixtures';
import { ChartFrame, ChartTable } from './ChartFrame';
import { CompareChart, type CompareSeries } from './CompareChart';
import { ForecastChart, intervalSource, quantileName } from './ForecastChart';
import { QueueChart } from './QueueChart';
import { ValidationChart } from './ValidationChart';

const day = (date: string, waiting: number | null, at_berth: number | null = 5): QueuePoint => ({
  date,
  waiting,
  at_berth,
  waiting_max: waiting,
  waiting_cargo: waiting,
  waiting_tanker: 0,
  berth_arrivals: null,
  wait_hours_mean: null,
});
const history = (start: string, end: string, series: QueuePoint[]): QueueResponse => ({
  ...queueResponse,
  start,
  end,
  stats: { ...queueResponse.stats, days: series.length },
  series,
});
const fourDays = history('2026-09-27', '2026-09-30', [day('2026-09-27', 3), day('2026-09-28', 4.2), day('2026-09-29', null), day('2026-09-30', 6.1)]);

const plot = () => screen.getByRole('application');
const liveText = () => document.querySelector('[aria-live="polite"]')?.textContent ?? '';

describe('ChartFrame', () => {
  it('is a figure with its title for a name, and leaves out the parts it was not given', () => {
    render(
      <ChartFrame title="Savannah queue, past 90 days" level={2}>
        <p>The chart</p>
      </ChartFrame>,
    );
    const figure = screen.getByRole('figure', { name: 'Savannah queue, past 90 days' });
    expect(within(figure).getByRole('heading', { level: 2 })).toBeInTheDocument();
    expect(figure).not.toHaveTextContent('Data date');
    expect(within(figure).queryByText('Show the figures as a table')).not.toBeInTheDocument();
  });

  it('says that old figures are shown while new ones load', () => {
    render(
      <ChartFrame title="Queue" busy>
        <p>The chart</p>
      </ChartFrame>,
    );
    expect(screen.getByRole('figure', { name: 'Queue' })).toHaveAttribute('aria-busy', 'true');
  });

  it('opens the table of the figures, in a box that the keyboard can scroll', async () => {
    const table = (
      <ChartTable label="Queue history">
        <tbody>
          <tr>
            <td>9.8</td>
          </tr>
        </tbody>
      </ChartTable>
    );
    render(
      <ChartFrame title="Queue" table={table}>
        <p>The chart</p>
      </ChartFrame>,
    );
    await userEvent.click(screen.getByText('Show the figures as a table'));
    expect(await screen.findByText('Hide the table')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Queue history' })).toHaveAttribute('tabindex', '0');
  });
});

describe('picking a day', () => {
  it('names the chart by what it shows, where and when, and tells how to read it', () => {
    render(<QueueChart data={fourDays} />);
    expect(plot()).toHaveAccessibleName('Ships waiting and at berth at Savannah, Sep 27 to Sep 30, 2026');
    expect(plot()).toHaveAccessibleDescription('The left and right arrow keys read the figures day by day.');
  });

  it('reads the picked day when the arrow keys move, and says so when it has no figure', async () => {
    const user = userEvent.setup();
    render(<QueueChart data={fourDays} />);
    expect(liveText()).toBe('');

    await user.tab();
    expect(plot()).toHaveFocus();
    expect(liveText()).toBe('');
    await user.keyboard('{ArrowLeft}');
    expect(liveText()).toBe('Sep 30, 2026. Ships waiting 6.1, at berth 5.0.');
    await user.keyboard('{ArrowLeft}');
    expect(liveText()).toBe('Sep 29, 2026. Ships waiting not available, at berth 5.0.');
    await user.keyboard('{Home}');
    expect(liveText()).toBe('Sep 27, 2026. Ships waiting 3.0, at berth 5.0.');
    await user.keyboard('{ArrowLeft}');
    expect(liveText()).toMatch(/^Sep 27, 2026/);
    await user.keyboard('{End}');
    expect(liveText()).toMatch(/^Sep 30, 2026/);
    await user.keyboard('{Escape}');
    expect(liveText()).toBe('');
    expect(plot()).not.toHaveTextContent('Wed, Sep 30, 2026');
  });

  it('shows the figures under the mouse without announcing them', async () => {
    const user = userEvent.setup();
    render(<QueueChart data={fourDays} />);
    await user.pointer({ target: plot(), coords: { clientX: 40, clientY: 100 } });
    expect(plot()).toHaveTextContent('Sun, Sep 27, 2026');
    expect(liveText()).toBe('');
    await user.unhover(plot());
    expect(plot()).not.toHaveTextContent('Sun, Sep 27, 2026');
  });

  it('keeps one live region for all charts, and takes it away with the last one', () => {
    const { rerender, unmount } = render(
      <>
        <QueueChart key="a" data={fourDays} />
        <QueueChart key="b" data={fourDays} />
      </>,
    );
    expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    rerender(<QueueChart key="a" data={fourDays} />);
    expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    unmount();
    expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(0);
  });
});

describe('QueueChart', () => {
  const note = () => screen.getByText(/^Daily averages of cargo ships and tankers/);

  it('says nothing about sampled or missing days for a window that has every day', () => {
    render(<QueueChart data={history('2026-09-29', '2026-09-30', [day('2026-09-29', 1), day('2026-09-30', 2)])} />);
    expect(note()).toHaveTextContent(/is left out\.$/);
  });

  it('says how many days have data, and why the line breaks', () => {
    render(<QueueChart data={fourDays} />);
    expect(note()).toHaveTextContent('The line breaks where days are missing.');
    expect(note()).not.toHaveTextContent('sampled');
    expect(note()).not.toHaveTextContent('of the 4 days');
  });

  it('explains the sampled days when the window reaches back before 2024', () => {
    render(<QueueChart data={history('2021-07-27', '2026-09-30', fourDays.series)} />);
    expect(note()).toHaveTextContent('4 of the 1,892 days have data. Before Jan 1, 2024 only sampled days were processed: each one has a dot.');
  });

  it('gives no last figure when the last day of the window has no data', () => {
    render(<QueueChart data={history('2026-09-27', '2026-09-30', fourDays.series.slice(0, 2))} />);
    expect(plot()).not.toHaveTextContent('4.2');
  });
});

describe('ForecastChart', () => {
  const horizons = [1, 2, 3, 4].map((h) => ({
    date: `2026-10-0${h}`,
    horizon_days: h,
    p10: 1,
    p50: 2 + h / 10,
    p90: 4 + h,
    model: h < 3 ? 'baseline:ar1 with gbm_quantile_cqr_v1 interval' : 'baseline:ar1',
  }));
  const forecast: ForecastAvailable = {
    port: 'Savannah',
    key: 'Savannah',
    origin: '2026-09-30',
    available: true,
    model: 'gbm_quantile_cqr_v1',
    target: 'ships waiting (daily mean)',
    interval: { coverage_pct: 80, lower: 'p10', upper: 'p90' },
    horizons,
    freshness,
  };

  it('starts at the last count and reads each day with its interval', async () => {
    const user = userEvent.setup();
    render(<ForecastChart forecast={forecast} observed={1.8} />);
    expect(plot()).toHaveAccessibleName('Forecast of ships waiting at Savannah, 4 days from Sep 30, 2026');
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(liveText()).toBe('Sep 30, 2026. Data date, observed: 1.8 ships waiting.');
    await user.keyboard('{ArrowRight}');
    expect(liveText()).toBe('Oct 1, 2026. Day 1: median 2.1, 80% interval 1.0 to 5.0.');
  });

  it('says where the interval comes from another method, in the chart and under it', () => {
    render(<ForecastChart forecast={forecast} observed={1.8} />);
    expect(plot()).toHaveTextContent('The interval changes method on day 3');
    expect(screen.getByText(/^The 80% interval is the range/)).toHaveTextContent(
      'should hold the daily average 8 times in 10. On days 3 and 4 it comes from the AR(1) baseline instead of the model, so its width changes there.',
    );
  });

  it('says nothing about methods when there is one', () => {
    render(<ForecastChart forecast={{ ...forecast, horizons: horizons.slice(0, 2) }} observed={null} />);
    expect(plot()).not.toHaveTextContent('changes method');
    expect(plot()).not.toHaveTextContent('Observed');
    expect(screen.getByText(/^The 80% interval is the range/)).toHaveTextContent(/8 times in 10\.$/);
  });

  it('reads the names that the API gives to quantiles and methods', () => {
    expect(['p10', 'p05', 'p2.5', 'p1', 'p11', 'p92', 'low'].map(quantileName)).toEqual(['10th', '5th', '2.5th', '1st', '11th', '92nd', 'low']);
    expect(intervalSource('baseline:ar1 with gbm_v1 interval')).toBe('gbm_v1');
    expect(intervalSource('baseline:ar1')).toBe('baseline:ar1');
    expect(intervalSource(undefined)).toBeNull();
  });
});

describe('CompareChart', () => {
  const series: CompareSeries[] = [
    { key: 'savannah', label: 'Savannah', slot: 0, points: [{ date: '2026-09-29', value: 3 }, { date: '2026-09-30', value: 3.1 }] },
    { key: 'oakland', label: 'Oakland', slot: 2, points: [{ date: '2026-09-29', value: 1.5 }] },
  ];
  const chart = (measure: 'waiting' | 'at_berth') => (
    <CompareChart series={series} start="2026-09-29" end="2026-09-30" measure={measure} title="Two ports" />
  );

  it('reads all ports for one day, also the one without a figure', async () => {
    const user = userEvent.setup();
    render(chart('waiting'));
    expect(plot()).toHaveAccessibleName('Ships waiting at Savannah and Oakland, Sep 29 to Sep 30, 2026');
    await user.tab();
    await user.keyboard('{End}');
    expect(liveText()).toBe('Sep 30, 2026. Ships waiting: Savannah 3.1, Oakland not available.');
    expect(plot()).toHaveTextContent('Not available: no figure for this day');
  });

  it('names what is counted, and has every figure in its table', () => {
    render(chart('at_berth'));
    expect(plot()).toHaveAccessibleName(/^Ships at berth at/);
    const table = screen.getByRole('table', { name: 'Ships at berth at Savannah and Oakland, day by day', hidden: true });
    const rows = within(table).getAllByRole('row', { hidden: true }).map((tr) => tr.textContent);
    expect(rows).toEqual(['DateSavannahOakland', 'Sep 30, 20263.1Not available: no figure for this day', 'Sep 29, 20263.01.5']);
  });
});

describe('ValidationChart', () => {
  const point = (date: string, bts: number | null, ours: number | null): ValidationPoint => ({
    date,
    port: 'Savannah',
    segment: 'Savannah',
    bts_awaiting_berth: bts,
    waiting_cargo_mean: null,
    waiting_large_cargo_mean: null,
    waiting_container_mean: ours,
  });
  const points = [point('2022-03-01', 12, 11.4), point('2024-02-06', 2, 1.6), point('2024-02-13', 4, 3.2)];

  it('compares every date, and shows which ones were not used to set the rules', () => {
    render(<ValidationChart port="Savannah" points={points} />);
    expect(screen.getByRole('figure', { name: 'Savannah, our count against the official one' })).toBeInTheDocument();
    expect(plot()).toHaveAccessibleName('Container ships waiting, our count against the official one, Savannah, Mar 1, 2022 to Feb 13, 2024');
    expect(plot()).toHaveTextContent('Not used to set our counting rules');
    expect(screen.getAllByRole('row', { hidden: true })).toHaveLength(4);
  });

  it('can start with the dates that were not used to set the rules', async () => {
    const user = userEvent.setup();
    render(<ValidationChart port="Savannah" points={points} period="held-out" />);
    expect(plot()).toHaveAccessibleName(/Feb 6 to Feb 13, 2024$/);
    expect(plot()).not.toHaveTextContent('Not used to set our counting rules');
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(liveText()).toBe('Feb 6, 2024. Official 2, ours 1.6.');
  });

  it('is only the legend and the chart without its frame', () => {
    render(<ValidationChart port="Savannah" points={points} frame={false} />);
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Lines' })).toHaveTextContent('Official BTS countDockWise count');
    expect(plot()).toBeInTheDocument();
  });

  it('says so when one of the two counts is missing for every date', () => {
    render(<ValidationChart port="Savannah" points={points.map((p) => ({ ...p, waiting_container_mean: null }))} />);
    expect(screen.getByText('No dates to compare')).toBeInTheDocument();
    expect(screen.queryByRole('application')).not.toBeInTheDocument();
  });
});
