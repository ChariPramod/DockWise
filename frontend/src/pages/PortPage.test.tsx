import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  Anomaly,
  ForecastAvailable,
  HorizonAccuracy,
  PortStatusResponse,
  PortSummary,
  Vessel,
  VesselsResponse,
  WaitAvailable,
  WaitUnavailable,
} from '../api/types';
import { freshness, meta, queueResponse, savannah } from '../test/fixtures';
import { jsonResponse, mockApi, type Routes } from '../test/http';
import { renderPage } from '../test/render';
import PortPage from './PortPage';
import { FlaggedDaysPanel } from './port/FlaggedDaysPanel';
import { ForecastPanel } from './port/ForecastPanel';
import { VesselPanel } from './port/VesselPanel';
import { WaitTimePanel } from './port/WaitTimePanel';

vi.mock('../components/maps/VesselMap', () => ({ VesselMap: () => <div data-testid="vessel-map" /> }));

/** Answers matchMedia as a window of that width would. */
function windowIs(width: number) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
    const matches = query.split(',').some((part) =>
      [...part.matchAll(/\((min|max)-width: (\d+)px\)/g)].every(([, side, px]) => (side === 'min' ? width >= Number(px) : width <= Number(px))),
    );
    return { matches, media: query, addEventListener: () => {}, removeEventListener: () => {} } as unknown as MediaQueryList;
  });
}
afterEach(() => void vi.restoreAllMocks());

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
  n_history: 5312,
  queue_now: 9.8,
};
const tooFewInAll: WaitUnavailable = {
  ...waitBase,
  available: false,
  reason: 'the models cover the ports that were busy enough over the year their ports were chosen on, and this is not one of them',
};

describe('WaitTimePanel', () => {
  const panel = () => screen.getByRole('region', { name: 'How long one ship waits' });

  it('gives the estimate for the day after the data date, the day it is for', async () => {
    mockApi({ '/ports/savannah/wait-time': waitEstimate });
    renderPage(<WaitTimePanel slug="savannah" portName="Savannah" />);
    await waitFor(() => expect(panel()).toHaveTextContent('A cargo ship arriving on Mar 19 had a 62% chance of having to wait. If it did, 44 hours was typical.'));
    expect(panel()).toHaveTextContent('For a ship arriving Mar 19, 2025');
    expect(panel()).toHaveTextContent('For a cargo ship arriving at Savannah on Mar 19, 2025, the day after the data date.');
    const figures = within(panel())
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(figures).toEqual(['Chance of having to wait62%Any wait at all', 'Median wait31 hOver all ships', '90th percentile wait96 h4.0 days']);
    expect(panel()).toHaveTextContent('Based on5,312 past calls');
  });

  it('says so when the ship size is a typical one, not one that was asked for', async () => {
    mockApi({ '/ports/savannah/wait-time': { ...waitEstimate, length_m: 200, length_assumed: true } });
    renderPage(<WaitTimePanel slug="savannah" portName="Savannah" />);
    await waitFor(() =>
      expect(panel()).toHaveTextContent('For a cargo ship of about 200 m (a typical size, as none was given) arriving at Savannah on Mar 19, 2025'),
    );
  });

  it('asks for the ship of the form only when it is sent, and not for a length out of range', async () => {
    const asked: string[] = [];
    mockApi({
      '/ports/savannah/wait-time': (url: URL) => {
        asked.push(url.search);
        const kind = url.searchParams.get('vessel_class') ?? 'cargo';
        const length = url.searchParams.get('length_m');
        return jsonResponse({ ...waitEstimate, vessel_class: kind, length_m: length && Number(length), probability_of_waiting: length ? 0.4 : 0.62 });
      },
    });
    renderPage(<WaitTimePanel slug="savannah" portName="Savannah" />);
    await waitFor(() => expect(panel()).toHaveTextContent('Any wait at all'));

    const length = screen.getByRole('textbox', { name: 'Length in metres (optional)' });
    fireEvent.click(screen.getByRole('button', { name: 'Tanker' }));
    fireEvent.change(length, { target: { value: '999' } });
    expect(length).not.toHaveAttribute('aria-invalid');
    fireEvent.click(screen.getByRole('button', { name: 'Estimate' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a length from 20 to 450 metres, or leave it empty.');
    expect(length).toHaveAttribute('aria-invalid', 'true');
    expect(length).toHaveAccessibleDescription(/Enter a length/);
    // The last result stays.
    expect(panel()).toHaveTextContent('For a cargo ship arriving at Savannah');
    expect(asked).toHaveLength(1);

    fireEvent.change(length, { target: { value: '180' } });
    fireEvent.click(screen.getByRole('button', { name: 'Estimate' }));
    await waitFor(() => expect(panel()).toHaveTextContent('For a tanker of about 180 m arriving at Savannah'));
    expect(asked).toHaveLength(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // The sentence beside it is about the first estimate and does not change.
    expect(panel()).toHaveTextContent('A cargo ship arriving on Mar 19 had a 62% chance');
  });

  it('has no form at a port without any estimate, and says why in plain words', async () => {
    mockApi({ '/ports/savannah/wait-time': tooFewInAll });
    renderPage(<WaitTimePanel slug="savannah" portName="Savannah" />);
    await waitFor(() => expect(panel()).toHaveTextContent('No wait estimate for this port'));
    expect(panel()).toHaveTextContent('The estimate covers only ports with enough waiting ships in the year it was built on. This port had too few.');
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Estimate' })).not.toBeInTheDocument();
  });

  it('keeps the form when only one class of ships has no estimate', async () => {
    mockApi({
      '/ports/savannah/wait-time': (url: URL) =>
        jsonResponse(
          url.searchParams.get('vessel_class') === 'tanker'
            ? { ...waitEstimate, vessel_class: 'tanker' }
            : { ...waitBase, available: false, reason: 'too few cargo calls at this port to estimate a wait' },
        ),
    });
    renderPage(<WaitTimePanel slug="savannah" portName="Savannah" />);
    await waitFor(() => expect(panel()).toHaveTextContent('No wait estimate for cargo ships at this port'));
    fireEvent.click(screen.getByRole('button', { name: 'Tanker' }));
    fireEvent.click(screen.getByRole('button', { name: 'Estimate' }));
    await waitFor(() => expect(panel()).toHaveTextContent('For a tanker arriving at Savannah'));
  });
});

const none = { count: 0, total: 0, items: [], available: true, freshness };

/** The answers for one port, with every output published unless `more` says otherwise. */
function mockPort(port: Partial<PortStatusResponse>, more: Routes = {}) {
  const status = { ...savannah, freshness, recent_anomalies: [], ...port };
  const at = `/ports/${status.slug}`;
  return mockApi({
    '/meta': meta,
    '/ports': { as_of: '2025-03-18', count: 1, ports: [status], freshness },
    [at]: status,
    [`${at}/queue`]: { ...queueResponse, port: status.port, key: status.key },
    [`${at}/forecast`]: { ...forecast, port: status.port, key: status.key },
    [`${at}/wait-time`]: { ...waitEstimate, port: status.port, key: status.key },
    [`${at}/vessels`]: { ...none, as_of_hour: null, port: status.port },
    '/anomalies': none,
    ...more,
  });
}
const open = (slug: string) => renderPage(<PortPage />, { path: '/ports/:slug', url: `/ports/${slug}` });
const sections = () => screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

describe('PortPage', () => {
  it('leads from the name of the port to its figures and on to Compare', async () => {
    mockPort({});
    open('savannah');
    expect(await screen.findByRole('heading', { level: 1, name: 'Savannah' })).toBeInTheDocument();
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(trail).getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/');
    expect(within(trail).getByRole('link', { name: 'East Coast' })).toHaveAttribute('href', '/?region=East%20Coast');
    expect(within(trail).getByText('Savannah')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Compare with other ports' })).toHaveAttribute('href', '/compare?ports=savannah');
    expect(sections()).toEqual([
      'Against its own past year',
      'Where the ships were',
      'Queue history',
      'Forecast',
      'How long one ship waits',
      'Recent flagged periods',
    ]);

    const figures = screen.getByRole('region', { name: 'Figures on the data date for Savannah' });
    expect(figures).toHaveTextContent('Ships waiting9.8Daily average, Mar 18, 2025');
    expect(figures).toHaveTextContent('The queue is below the 75th percentile of the past 365 days, so the status is Normal.');
    expect(within(figures).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Ships at berth8.8Daily average. Past year’s mean, 9.5',
      expect.stringContaining('Needs sampled days in both weeks'),
      'Against normal−14%Normal is the past year’s mean, 11.3',
    ]);
  });

  it('gives a dash and the reason for a figure that is not there, never a zero', async () => {
    mockPort({ vs_normal_pct: null, normal: { ...savannah.normal, waiting_mean: 0.4 }, at_berth: null });
    open('savannah');
    const figures = await screen.findByRole('region', { name: 'Figures on the data date for Savannah' });
    const [berth, , normal] = within(figures).getAllByRole('listitem');
    expect(normal).toHaveTextContent('Normal level under 0.5 ships');
    expect(normal).not.toHaveTextContent(/\d%/);
    expect(berth).toHaveTextContent('No figure for this port on the data date');
    expect(berth).not.toHaveTextContent('0.0');
  });

  it('has figures but no status, forecast, estimate or flags for a port that is not monitored', async () => {
    const note = 'Empire is not monitored: over the past year it averaged fewer than one ship at berth or waiting a day. Its daily figures are shown, but it has no status, forecast or waiting-time estimate.';
    const fetched = mockPort({ ...empire, note });
    open('empire');
    expect(await screen.findByRole('heading', { level: 1, name: 'Empire' })).toBeInTheDocument();
    expect(await screen.findByText('Not monitored')).toBeInTheDocument();
    expect(screen.getByText(note)).toBeInTheDocument();
    expect(screen.queryByText('Normal')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Figures on the data date for Empire' })).toHaveTextContent('This port has no status.');
    await waitFor(() => expect(sections()).toEqual(['Against its own past year', 'Where the ships were', 'Queue history']));
    expect(screen.queryByText('62%')).not.toBeInTheDocument();
    expect(fetched).toHaveBeenCalled();
  });

  it('is only the head and the note when the archive has nothing for a port', async () => {
    const note = 'Empire is not monitored: the AIS archive has no figures for it over the past year. It has no daily figures, status, forecast or waiting-time estimate.';
    mockPort({ ...empire, waiting: null, at_berth: null, note });
    open('empire');
    expect(await screen.findByText(note)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument());
    expect(screen.queryByRole('link', { name: 'Compare with other ports' })).not.toBeInTheDocument();
  });

  it('says what is wrong once when the API does not answer, and shows no section', async () => {
    mockApi({ '/meta': () => Promise.reject(new TypeError('failed')), '/ports/savannah': () => Promise.reject(new TypeError('failed')) });
    open('savannah');
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the DockWise API');
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1);
    expect(sections()).toEqual(['Cannot reach the DockWise API']);
  });

  it('keeps the rest of the page when one section fails', async () => {
    mockPort({}, { '/ports/savannah/vessels': () => jsonResponse({ detail: 'broken' }, 500) });
    open('savannah');
    const ships = await screen.findByRole('region', { name: 'Where the ships were' });
    await waitFor(() => expect(ships).toHaveTextContent('The ship positions could not be loaded'));
    expect(within(ships).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(ships).not.toHaveTextContent('No ships');
    await waitFor(() => expect(screen.getByRole('region', { name: 'How long one ship waits' })).toHaveTextContent('62%'));
  });

  it('offers the ports that a name could mean', async () => {
    mockApi({
      '/meta': meta,
      '/ports': { as_of: '2025-03-18', count: 1, ports: [savannah], freshness },
      '/ports/sav': () => jsonResponse({ detail: "no single port matches 'sav'", candidates: ['Savannah'] }, 404),
    });
    open('sav');
    expect(await screen.findByRole('heading', { level: 1, name: 'No port with this name' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('link', { name: 'Savannah' })).toHaveAttribute('href', '/ports/savannah'));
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
    const panel = await screen.findByRole('region', { name: 'Forecast' });
    await waitFor(() => expect(panel).toHaveTextContent('about flat'));
    expect(panel).toHaveTextContent('The 90% interval runs from the 5th to the 95th percentile.');
    expect(within(panel).getByRole('list', { name: 'What is drawn' })).toHaveTextContent('90% interval');
    expect(panel).not.toHaveTextContent('80%');
  });

  it("reports the served method's backtest by horizon, and says the method was chosen on all of it", async () => {
    mockApi({ '/ports/savannah/forecast': forecast });
    renderPage(<ForecastPanel slug="savannah" observed={1.8} />);
    const panel = await screen.findByRole('region', { name: 'Forecast' });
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
  const panel = () => screen.getByRole('region', { name: 'Where the ships were' });
  const show = (answer: Partial<VesselsResponse>) => {
    mockApi({ '/ports/savannah/vessels': { as_of_hour: '2025-03-18 23:00:00', count: answer.items?.length ?? 0, port: 'Savannah', items: [], available: true, freshness, ...answer } });
    renderPage(<VesselPanel slug="savannah" portName="Savannah" at={[32.1, -81.1]} />);
  };
  const ship = (mmsi: number, name: string | null, state: string, more: Partial<Vessel> = {}): Vessel => ({
    mmsi,
    name,
    state,
    class: 'cargo',
    length_m: 190,
    port: 'Savannah',
    lat: 31.9,
    lon: -80.8,
    waited_hours: null,
    p_berth_24h: null,
    ...more,
  });
  const ships = [
    ship(4, 'DOCKED', 'berth'),
    ship(5, 'BACK', 'waiting', { waited_hours: 9, no_estimate_reason: 'waiting again after a berth; the model covers less' }),
    ship(1, 'QUEUED', 'waiting', { waited_hours: 30, p_berth_24h: 0.4, class: 'tanker' }),
    ship(3, 'LAID UP', 'idle'),
    ship(2, null, 'waiting', { waited_hours: 400, length_m: null, no_estimate_reason: 'waited 400 h; the model covers the first 336 h of a wait' }),
  ];

  it('shows a missing ship list as unavailable, never as a port without ships', async () => {
    show({ available: false, reason: 'the ship positions are not part of this snapshot', as_of_hour: null });
    await waitFor(() => expect(panel()).toHaveTextContent('Ship positions are not published'));
    expect(panel()).toHaveTextContent('The ship positions are not part of this snapshot.');
    expect(panel()).not.toHaveTextContent('No ships at this port');
    expect(screen.queryByTestId('vessel-map')).not.toBeInTheDocument();
  });

  it('says when there were no ships, without a map or a list', async () => {
    show({ items: [], as_of_hour: null });
    expect(await screen.findByText('No ships at this port in the last hour of the data.')).toBeInTheDocument();
    expect(screen.queryByTestId('vessel-map')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('counts the ships of the hour, the idle ones not as waiting', async () => {
    show({ items: ships });
    await waitFor(() =>
      expect(panel()).toHaveTextContent('Positions at 23:00 UTC on Mar 18, 2025, the last hour in the data. 3 ships were waiting and 1 was at berth.'),
    );
  });

  it('opens a list with the ship that has waited longest on top, and the reason beside a missing chance', async () => {
    show({ items: ships });
    const button = await screen.findByRole('button', { name: 'List the 5 ships' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    const list = screen.getByRole('region', { name: 'Ships at Savannah in the last hour of the data' });
    expect(list).toHaveAttribute('tabindex', '0');
    const rows = within(list).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual(['Unnamed', 'QUEUED', 'BACK', 'LAID UP', 'DOCKED']);
    expect(rows[0]).toHaveTextContent(/^WaitingCargo ship/);
    expect(rows[0]).toHaveTextContent('Waited too long to judge');
    expect(rows[1]).toHaveTextContent('Tanker, 190 m');
    expect(rows[1]).toHaveTextContent('30 hours');
    expect(rows[1]).toHaveTextContent('40%');
    expect(rows[2]).toHaveTextContent('Waiting again after a berth');
    expect(rows[2]).not.toHaveTextContent('the model covers less');
    expect(rows[3]).toHaveTextContent('Idle for over 30 days');
    fireEvent.click(screen.getByRole('button', { name: 'Hide the list' }));
    expect(screen.queryByRole('region', { name: /^Ships at Savannah/ })).not.toBeInTheDocument();
  });

  it('stacks the list on a phone, with the same facts', async () => {
    windowIs(390);
    show({ items: ships });
    fireEvent.click(await screen.findByRole('button', { name: 'List the 5 ships' }));
    const list = screen.getByRole('region', { name: 'Ships at Savannah in the last hour of the data' });
    expect(within(list).queryByRole('table')).not.toBeInTheDocument();
    const [first, second] = within(list).getAllByRole('listitem');
    expect(first).toHaveTextContent('Waited too long to judge');
    expect(second).toHaveTextContent('Tanker, 190 mWaiting');
    expect(second).toHaveTextContent('Chance of a berth within 24 hours40%');
  });
});

describe('FlaggedDaysPanel', () => {
  const panel = () => screen.getByRole('region', { name: 'Recent flagged periods' });
  const period = (date: string, more: Partial<Anomaly> = {}): Anomaly => ({
    port: 'Savannah',
    key: 'Savannah',
    date,
    end_date: date,
    peak_date: date,
    days: 1,
    kind: 'queue_above_95th_percentile',
    score: 1.2,
    observed: 25.5,
    expected: 19.5,
    explanation: 'Ships waiting were far above the usual level.',
    event: null,
    ...more,
  });
  const periods = [
    period('2025-02-03', { end_date: '2025-02-05', peak_date: '2025-02-04', days: 3, event: 'Port closure for fog' }),
    period('2025-01-21', { kind: 'berth_activity_drop', observed: 0.4, expected: 3.1, explanation: 'unusually few ships at berth' }),
    ...['2025-01-12', '2025-01-10', '2025-01-08', '2025-01-06'].map((date) => period(date)),
  ];
  const show = (answer: object) => {
    const fetched = mockApi({ '/anomalies': { count: periods.length, total: periods.length, items: periods, available: true, freshness, ...answer } });
    renderPage(<FlaggedDaysPanel slug="savannah" portName="Savannah" />);
    return fetched;
  };

  it('lists the newest periods in a table with their peak, threshold and event', async () => {
    windowIs(1440);
    const fetched = show({});
    const table = await screen.findByRole('table', { name: 'Flagged periods at Savannah, newest first' });
    expect(String(fetched.mock.calls[0]?.[0])).toMatch(/port=savannah&limit=8|limit=8&port=savannah/);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(6);
    expect(within(rows[0]!).getByRole('rowheader')).toHaveTextContent('Feb 3 to 5, 20253 days, peak on Feb 4');
    expect(rows[0]).toHaveTextContent('25.5');
    expect(rows[0]).toHaveTextContent('19.5');
    expect(rows[0]).toHaveTextContent('Port closure for fog');
    expect(rows[2]).toHaveTextContent('No listed event');
    expect(screen.getByRole('link', { name: 'All flagged periods for Savannah' })).toHaveAttribute('href', '/alerts?port=savannah');
  });

  it('does not call the figures of another kind a peak and a threshold', async () => {
    windowIs(1440);
    show({});
    const table = await screen.findByRole('table');
    const drop = within(table).getAllByRole('row')[2];
    expect(drop).toHaveTextContent('Unusually few ships at berth.');
    expect(drop).not.toHaveTextContent('3.1');
  });

  it('shows four of them on a phone, as a list', async () => {
    windowIs(390);
    show({});
    const list = await screen.findByRole('list', { name: 'Flagged periods at Savannah, newest first' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('tells no periods from none published', async () => {
    show({ items: [], count: 0, total: 0 });
    await waitFor(() => expect(panel()).toHaveTextContent('No flagged periods for this port'));
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('does not call an unpublished output a quiet port', async () => {
    show({ items: [], count: 0, total: 0, available: false });
    await waitFor(() => expect(panel()).toHaveTextContent('Flagged periods are not published'));
    expect(panel()).not.toHaveTextContent('No flagged periods');
  });
});
