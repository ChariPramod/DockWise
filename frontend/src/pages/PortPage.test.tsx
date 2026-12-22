import { render, screen, waitFor, within } from '@testing-library/react';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type {
  ForecastAvailable,
  HorizonAccuracy,
  PortStatusResponse,
  PortSummary,
  QueueResponse,
  VesselsResponse,
  WaitAvailable,
  WaitUnavailable,
} from '../api/types';
import { QueueChart } from '../components/charts/QueueChart';
import { freshness, meta, queueResponse, savannah } from '../test/fixtures';
import { mockApi } from '../test/http';
import { renderPage } from '../test/render';
import PortPage from './PortPage';
import { ForecastPanel } from './port/ForecastPanel';
import { VesselPanel } from './port/VesselPanel';
import { WaitTimePanel } from './port/WaitTimePanel';

vi.mock('../components/maps/VesselMap', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../components/maps/VesselMap')>()),
  VesselMap: () => <div data-testid="vessel-map" />,
}));
// jsdom cannot measure; give charts a fixed size.
vi.mock('recharts', async (importOriginal) => {
  const mod = await importOriginal<typeof import('recharts')>();
  return {
    ...mod,
    ResponsiveContainer: ({ children }: { children: ReactNode }) =>
      isValidElement(children) ? cloneElement(children as ReactElement<{ width?: number; height?: number }>, { width: 800, height: 300 }) : null,
  };
});

const waitBase = {
  port: 'Savannah',
  key: 'Savannah',
  vessel_class: 'cargo' as const,
  length_m: null,
  as_of: '2025-03-18',
  arrival_date: '2025-03-19',
  freshness,
};
const waitEstimate: WaitAvailable = {
  ...waitBase,
  available: true,
  basis: 'model',
  probability_of_waiting: 0.62,
  wait_hours_p50: 31,
  wait_hours_p90: 96,
  typical_wait_if_waiting_hours: 44,
  n_history: 312,
  queue_now: 9.8,
};

describe('WaitTimePanel', () => {
  it('gives the estimate for the day after the data date, the day it is for', async () => {
    mockApi({ '/ports/savannah/wait-time': waitEstimate });
    renderPage(<WaitTimePanel slug="savannah" portName="Savannah" />);
    const panel = screen.getByRole('region', { name: 'Waiting-time estimate' });
    await waitFor(() => expect(panel).toHaveTextContent('62%'));
    expect(panel).toHaveTextContent('For a cargo ship arriving at Savannah on Mar 19, 2025 (the day after the data date, Mar 18, 2025):');
    expect(panel.querySelector('.data-date-pill')).toHaveTextContent('For a ship arriving Mar 19, 2025');
    expect(panel).not.toHaveTextContent('(the data date)');
  });

  it('says so when the ship size is a typical one, not one that was asked for', async () => {
    mockApi({ '/ports/savannah/wait-time': { ...waitEstimate, length_m: 200, length_assumed: true } });
    renderPage(<WaitTimePanel slug="savannah" portName="Savannah" />);
    const panel = screen.getByRole('region', { name: 'Waiting-time estimate' });
    await waitFor(() => expect(panel).toHaveTextContent('62%'));
    expect(panel).toHaveTextContent('For a cargo ship of about 200 m (a typical size, as none was given) arriving at Savannah');
  });
});

// Empire, OR: one of the ports the archive covers but that is too quiet to monitor.
const empire: PortSummary = {
  ...savannah,
  port: 'Empire',
  key: 'Empire',
  slug: 'empire',
  locode: null,
  region: 'West Coast',
  monitored: false,
  status: null,
  waiting: 0.2,
  at_berth: 0.1,
  vs_normal_pct: null,
};
const empireStatus: PortStatusResponse = {
  ...empire,
  freshness,
  recent_anomalies: [],
  note: 'Empire is not monitored: over the past year it averaged fewer than one ship at berth or waiting a day. Its daily figures are shown, but it has no status, forecast or waiting-time estimate.',
};
const tooQuiet = 'over the past year it averaged fewer than one ship at berth or waiting a day';
const notMonitored = { reason: `this port is not monitored: ${tooQuiet}`, port: 'Empire', key: 'Empire' };

function mockUnmonitoredPort(wait: unknown, status: Partial<PortStatusResponse> = {}) {
  mockApi({
    '/meta': meta,
    '/ports/empire': { ...empireStatus, ...status },
    '/ports/empire/queue': { ...queueResponse, port: 'Empire', key: 'Empire' },
    '/ports/empire/forecast': { ...notMonitored, origin: '2025-03-18', available: false, horizons: [], freshness },
    '/ports/empire/wait-time': wait,
    '/ports/empire/vessels': { as_of_hour: null, count: 0, port: 'Empire', items: [], available: true, freshness },
    '/anomalies': { count: 0, items: [], available: true, freshness },
  });
}

describe('PortPage for a port that is not monitored', () => {
  it('shows "not monitored" and no wait estimate, as the API says (change 4)', async () => {
    const wait: WaitUnavailable = { ...waitBase, ...notMonitored, available: false };
    mockUnmonitoredPort(wait);
    renderPage(<PortPage />, { path: '/ports/:slug', url: '/ports/empire' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Empire' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Not monitored' })).toHaveTextContent('no status, forecast or waiting-time estimate');
    const status = screen.getByRole('region', { name: 'On the data date' });
    expect(within(status).getByText('Not monitored')).toBeInTheDocument();
    expect(screen.queryByText('Normal')).not.toBeInTheDocument();

    const panel = screen.getByRole('region', { name: 'Waiting-time estimate' });
    await waitFor(() => expect(panel).toHaveTextContent('No waiting-time estimate'));
    expect(panel).toHaveTextContent(`This port is not monitored: ${tooQuiet}.`);
    expect(panel).not.toHaveTextContent('Once published');
    expect(panel).not.toHaveTextContent('Chance of having to wait');
  });

  it('never shows an estimate under the note, even if the payload carries one', async () => {
    mockUnmonitoredPort({ ...waitEstimate, port: 'Empire', key: 'Empire' });
    renderPage(<PortPage />, { path: '/ports/:slug', url: '/ports/empire' });

    const panel = await screen.findByRole('region', { name: 'Waiting-time estimate' });
    await waitFor(() => expect(panel).toHaveTextContent('No waiting-time estimate'));
    expect(panel).toHaveTextContent('This port is not monitored.');
    expect(panel).not.toHaveTextContent('Chance of having to wait');
    expect(panel).not.toHaveTextContent('62%');
  });

  it("gives the API's reason for not monitoring a port, never a cause of its own", async () => {
    const why = 'the AIS archive has no figures for it over the past year';
    const note = `Empire is not monitored: ${why}. Its daily figures are shown, but it has no status, forecast or waiting-time estimate.`;
    mockUnmonitoredPort({ ...waitBase, ...notMonitored, reason: `this port is not monitored: ${why}`, available: false }, { note });
    renderPage(<PortPage />, { path: '/ports/:slug', url: '/ports/empire' });

    const panel = await screen.findByRole('region', { name: 'Waiting-time estimate' });
    await waitFor(() => expect(panel).toHaveTextContent(`This port is not monitored: ${why}.`));
    expect(screen.getByRole('complementary', { name: 'Not monitored' })).toHaveTextContent(note);
    // Few ships is one cause; this port has another, so neither panel may claim it.
    expect(panel).not.toHaveTextContent(/too few ships|fewer than/i);
    expect(screen.getByRole('region', { name: 'On the data date' })).not.toHaveTextContent(/too few ships|fewer than/i);
  });
});

function accuracyAt(horizon: number, extra: Partial<HorizonAccuracy> = {}): HorizonAccuracy {
  return {
    // The served method as the model card names it: "model" or a baseline's name.
    median: 'model',
    interval: 'model',
    mae: 0.6575 + horizon / 100,
    mae_ar1: 0.6649 + horizon / 100,
    skill_vs_ar1: 0.011,
    coverage: 0.836,
    n: 14091,
    scored_on: '2026-03-31 to 2026-09-29',
    ...extra,
  };
}

const forecast: ForecastAvailable = {
  port: 'Savannah',
  key: 'Savannah',
  origin: '2026-09-30',
  available: true,
  model: 'gbm_quantile_cqr_v1',
  size_group: 'normal queue under 3 ships',
  target: 'ships waiting (daily mean)',
  // Not the usual 80, to show the figure is read from the API.
  interval: { coverage_pct: 90, lower: 'p05', upper: 'p95' },
  horizons: [1, 7, 14].map((h) => ({ date: `2026-10-${String(h).padStart(2, '0')}`, horizon_days: h, p10: 1, p50: 2, p90: 4, model: 'gbm_quantile_cqr_v1' })),
  summary: { horizon_days: 7, p50: 2, waiting_on_origin: 1.8, change_vs_today: 0.2, direction: 'about flat' },
  accuracy: { '14': accuracyAt(14), '1': accuracyAt(1), '7': accuracyAt(7, { median: 'ar1', skill_vs_ar1: 0, coverage: 0.78 }) },
  freshness,
};

describe('ForecastPanel', () => {
  it('names the interval from the coverage the API states, not a fixed 80%', async () => {
    mockApi({ '/ports/savannah/forecast': forecast });
    renderPage(<ForecastPanel slug="savannah" observed={1.8} />);
    const panel = await screen.findByRole('region', { name: 'Forecast: ships waiting, 1 to 14 days ahead' });
    await waitFor(() => expect(panel).toHaveTextContent('about flat'));
    expect(within(panel).getByRole('table', { name: /Ships waiting forecast/ })).toHaveTextContent('The 90% interval runs from p05 to p95.');
    expect(within(panel).getByRole('list', { name: 'Series' })).toHaveTextContent('90% interval (p05 to p95)');
    expect(panel).not.toHaveTextContent('80%');
  });

  it("reports the served method's backtest by horizon, and says the method was chosen on all of it", async () => {
    mockApi({ '/ports/savannah/forecast': forecast });
    renderPage(<ForecastPanel slug="savannah" observed={1.8} />);
    const panel = await screen.findByRole('region', { name: 'Forecast: ships waiting, 1 to 14 days ahead' });
    const table = await within(panel).findByRole('table', { name: /Scored on the later part of the backtest/ });

    expect(panel).toHaveTextContent('Backtest accuracy of the served method at ports with a normal queue under 3 ships, scored on its later part');
    expect(table).toHaveTextContent('Scored on the later part of the backtest, Mar 31, 2026 to Sep 29, 2026. The method was chosen on the whole backtest, which includes that part');
    expect(table).toHaveTextContent('model is the forecasting model and any other name a baseline');
    expect(table).toHaveTextContent('against 90% intended');
    const rows = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((tr) => Array.from(tr.querySelectorAll('th, td'), (cell) => cell.textContent));
    expect(rows).toEqual([
      ['1', 'model', 'model', '0.67', '+1.1%', '84%', '14,091'],
      ['7', 'ar1', 'model', '0.73', '0.0%', '78%', '14,091'],
      ['14', 'model', 'model', '0.80', '+1.1%', '84%', '14,091'],
    ]);
  });
});

describe('VesselPanel', () => {
  it('shows a missing ship list as unavailable, never as a port without ships', async () => {
    const missing: VesselsResponse = {
      as_of_hour: null,
      count: 0,
      port: 'Savannah',
      items: [],
      available: false,
      reason: 'the ship positions are not part of this snapshot',
      freshness,
    };
    mockApi({ '/ports/savannah/vessels': missing });
    renderPage(<VesselPanel slug="savannah" portName="Savannah" />);
    const panel = screen.getByRole('region', { name: 'Ships at the port in the last observed hour' });
    await waitFor(() => expect(panel).toHaveTextContent('Ship positions are not published'));
    expect(panel).toHaveTextContent('The ship positions are not part of this snapshot.');
    expect(panel).not.toHaveTextContent('No ships waiting or at berth');
    expect(screen.queryByTestId('vessel-map')).not.toBeInTheDocument();
  });

  it('lists ships waiting over 30 days as idle, not in the waiting count', async () => {
    const ship = { class: 'cargo', length_m: 190, port: 'Savannah', lat: 31.9, lon: -80.8 };
    mockApi({
      '/ports/savannah/vessels': {
        as_of_hour: '2025-03-18 23:00:00',
        count: 5,
        port: 'Savannah',
        items: [
          { ...ship, mmsi: 5, name: 'BACK', state: 'waiting', waited_hours: 9, p_berth_24h: null, no_estimate_reason: 'waiting again after a berth; the model covers less' },
          { ...ship, mmsi: 1, name: 'QUEUED', state: 'waiting', waited_hours: 30, p_berth_24h: 0.4 },
          { ...ship, mmsi: 2, name: 'LONG', state: 'waiting', waited_hours: 400, p_berth_24h: null, no_estimate_reason: 'waited 400 h' },
          { ...ship, mmsi: 3, name: 'LAID UP', state: 'idle', waited_hours: null, p_berth_24h: null },
          { ...ship, mmsi: 4, name: 'DOCKED', state: 'berth', waited_hours: null, p_berth_24h: null },
        ],
        available: true,
        freshness,
      },
    });
    renderPage(<VesselPanel slug="savannah" portName="Savannah" />);
    const panel = screen.getByRole('region', { name: 'Ships at the port in the last observed hour' });
    await waitFor(() => expect(panel).toHaveTextContent('3 waiting and 1 at berth'));
    expect(panel).toHaveTextContent('1 more has been waiting for over 30 days: idle rather than queueing, and not counted.');
    expect(within(panel).getByRole('row', { name: /LAID UP/, hidden: true })).toHaveTextContent('Idle (over 30 days)');
    expect(within(panel).getByRole('row', { name: /LONG/, hidden: true })).toHaveTextContent('waited too long to judge');
    const back = within(panel).getByRole('row', { name: /BACK/, hidden: true });
    expect(back).toHaveTextContent('waiting again after a berth');
    expect(back).not.toHaveTextContent('the model covers less');
  });

  it('still says when the archive shows no ships', async () => {
    mockApi({ '/ports/savannah/vessels': { as_of_hour: null, count: 0, port: 'Savannah', items: [], available: true, freshness } });
    renderPage(<VesselPanel slug="savannah" portName="Savannah" />);
    expect(await screen.findByText('No ships waiting or at berth in the last observed hour')).toBeInTheDocument();
  });
});

describe('QueueChart caption', () => {
  const days = ['2026-07-03', '2026-08-15', '2026-09-30'];
  const queueWindow = (start: string): QueueResponse => ({
    ...queueResponse,
    start,
    end: '2026-09-30',
    series: queueResponse.series.map((p, i) => ({ ...p, date: days[i] ?? p.date })),
  });
  const SAMPLED = /sampled days only/;

  it('says nothing about sampled days for a window that has every day', () => {
    const { container } = render(<QueueChart data={queueWindow('2026-07-03')} />);
    const caption = container.querySelector('figcaption');
    expect(caption).toHaveTextContent('Jul 3, 2026 to Sep 30, 2026: 3 of 90 days have data, marked by dots.');
    expect(caption).not.toHaveTextContent(SAMPLED);
  });

  it('explains the sampled days when the window reaches back before 2024', () => {
    const { container } = render(<QueueChart data={queueWindow('2021-07-27')} />);
    expect(container.querySelector('figcaption')).toHaveTextContent(
      'The archive is processed for every day from Jan 1, 2024, and for sampled days only before that.',
    );
  });
});
