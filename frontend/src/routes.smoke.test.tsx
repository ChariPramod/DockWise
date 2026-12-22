/**
 * Every route rendered with the full layout and API payloads in the shapes the API
 * sends: once as the current snapshot publishes them (forecasts, wait times, flagged
 * days and model cards not yet published), once with everything published, which the
 * live snapshot cannot exercise yet. Catches render-time errors the type checker cannot.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { PortSummary } from './api/types';
import { NOTE_GROUPS } from './pages/methodNotes';
import { routes } from './routes';
import { aberdeen, charleston, compareResponse, freshness, meta, portsResponse, queueResponse, savannah } from './test/fixtures';
import { jsonResponse } from './test/http';

vi.mock('./components/maps/PortMap', () => ({
  PortMap: ({ ports }: { ports: PortSummary[] }) => <div data-testid="port-map">{ports.length} ports on the map</div>,
}));
vi.mock('./components/maps/VesselMap', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./components/maps/VesselMap')>()),
  VesselMap: () => <div data-testid="vessel-map" />,
}));
// jsdom cannot measure; give charts a fixed size so their marks actually render.
vi.mock('recharts', async (importOriginal) => {
  const mod = await importOriginal<typeof import('recharts')>();
  return {
    ...mod,
    ResponsiveContainer: ({ children }: { children: ReactNode }) =>
      isValidElement(children) ? cloneElement(children as ReactElement<{ width?: number; height?: number }>, { width: 800, height: 300 }) : null,
  };
});

const laLb: PortSummary = {
  ...savannah,
  port: 'Los Angeles-Long Beach',
  key: 'Los Angeles-Long Beach',
  slug: 'los-angeles-long-beach',
  locode: 'USLAX',
  region: 'West Coast',
  quirk: null,
};
const PORTS: Record<string, PortSummary> = {
  savannah,
  charleston,
  aberdeen,
  'los-angeles-long-beach': laLb,
  'la-lb': laLb,
};

const vessels = {
  as_of_hour: '2025-03-18 23:00:00',
  count: 2,
  port: 'Savannah',
  available: true,
  items: [
    { mmsi: 215560000, name: 'APL SENTOSA', class: 'cargo', length_m: 369.0, state: 'waiting', port: 'Savannah', lat: 31.9647, lon: -80.2891, waited_hours: 30, p_berth_24h: 0.4, hours_to_even: 36, no_estimate_reason: null },
    { mmsi: 256820000, name: 'ARCADIA', class: 'cargo', length_m: 180.0, state: 'berth', port: 'Savannah', lat: 32.0797, lon: -81.0627 },
  ],
  freshness,
};

const validation = {
  available: true,
  series: [
    { date: '2021-07-27', port: 'Los Angeles-Long Beach', segment: 'Los Angeles-Long Beach, queue near shore', bts_awaiting_berth: 26.0, waiting_cargo_mean: 26.8, waiting_large_cargo_mean: 20.4, waiting_container_mean: 17.9 },
    { date: '2021-08-03', port: 'Los Angeles-Long Beach', segment: 'Los Angeles-Long Beach, queue near shore', bts_awaiting_berth: 25.0, waiting_cargo_mean: 25.5, waiting_large_cargo_mean: 20.8, waiting_container_mean: 18.2 },
    { date: '2024-12-24', port: 'Savannah', segment: 'Savannah', bts_awaiting_berth: 3.0, waiting_cargo_mean: 2.7, waiting_large_cargo_mean: 2.0 },
    { date: '2025-01-07', port: 'Savannah', segment: 'Savannah, held-out period', bts_awaiting_berth: 6.0, waiting_cargo_mean: 5.9, waiting_large_cargo_mean: 4.1 },
  ],
  agreement: [] as Record<string, unknown>[],
  freshness,
};

function forecastFor(p: PortSummary, published: boolean) {
  if (!published) {
    return { port: p.port, key: p.key, origin: '2025-03-18', available: false, horizons: [], freshness, reason: 'no forecast is published for this port' };
  }
  const horizons = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(Date.UTC(2025, 2, 19 + i)).toISOString().slice(0, 10);
    return { date: day, horizon_days: i + 1, p10: 6 + i * 0.1, p50: 10 + i * 0.2, p90: 15 + i * 0.4 };
  });
  // The served method's backtest, scored on its later part.
  const accuracy = Object.fromEntries(
    horizons.map((h) => [
      String(h.horizon_days),
      {
        median: 'ar1',
        interval: 'model',
        mae: 0.66 + h.horizon_days * 0.05,
        mae_ar1: 0.66 + h.horizon_days * 0.05,
        skill_vs_ar1: 0,
        coverage: 0.84,
        n: 14091,
        scored_on: '2024-12-01 to 2025-03-04',
      },
    ]),
  );
  return {
    port: p.port,
    key: p.key,
    origin: '2025-03-18',
    available: true,
    model: 'baseline:ar1 with gbm_quantile_cqr_v1 interval',
    size_group: 'normal queue of 3 or more',
    target: 'ships waiting (daily mean)',
    interval: { coverage_pct: 80, lower: 'p10', upper: 'p90' },
    horizons,
    summary: { horizon_days: 7, p50: 11.2, waiting_on_origin: 9.8, change_vs_today: 1.4, direction: 'rising' },
    accuracy,
    freshness,
  };
}

function waitFor_(p: PortSummary, url: URL, published: boolean) {
  const base = {
    port: p.port,
    key: p.key,
    vessel_class: url.searchParams.get('vessel_class') ?? 'cargo',
    length_m: url.searchParams.has('length_m') ? Number(url.searchParams.get('length_m')) : null,
    as_of: '2025-03-18',
    arrival_date: '2025-03-19',
    freshness,
  };
  if (!published) return { ...base, available: false, reason: 'waiting-time model not published yet' };
  return {
    ...base,
    available: true,
    basis: 'model',
    probability_of_waiting: 0.62,
    wait_hours_p50: 31,
    wait_hours_p90: 96,
    typical_wait_if_waiting_hours: 44,
    n_history: 312,
    queue_now: 9.8,
  };
}

// Flagged periods: runs of days, dated by their first day and described at their peak.
const anomalies = {
  count: 2,
  available: true,
  items: [
    { port: 'Savannah', key: 'Savannah', date: '2025-02-03', end_date: '2025-02-05', peak_date: '2025-02-04', days: 3, kind: 'queue_above_95th_percentile', score: 3.4, observed: 25.5, expected: 19.5, explanation: 'Ships waiting were far above the usual level.', event: null },
    { port: 'Charleston', key: 'Charleston', date: '2025-01-21', end_date: '2025-01-21', peak_date: '2025-01-21', days: 1, kind: 'berth_activity_drop', score: 2.2, observed: 0.4, expected: 3.1, explanation: 'Unusually few ships at berth.', event: 'Port closure for fog' },
  ],
  freshness,
};

const models = {
  queue_forecast: { model: 'lightgbm', trained_through: '2024-12-31', serving_accuracy: { mae: 2.1 }, features: ['lag_7', 'lag_14'] },
  labels: { agreement: [{ port: 'Savannah', segment: 'Savannah', r: 0.81, mae: 3.2 }] },
};

function api(published: boolean) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    const path = url.pathname.replace(/^\/api\/v3/, '');
    if (path === '/meta') return jsonResponse(meta);
    if (path === '/ports') return jsonResponse(portsResponse);
    if (path === '/anomalies') return jsonResponse(published ? anomalies : { count: 0, items: [], available: false, freshness });
    if (path === '/compare') return jsonResponse(compareResponse);
    if (path === '/models') return jsonResponse(published ? models : {});
    if (path === '/validation') return jsonResponse(published ? { ...validation, agreement: models.labels.agreement } : validation);
    if (path === '/explain') {
      const topic = url.searchParams.get('topic') ?? '';
      const t = NOTE_GROUPS.flatMap((g) => g.topics).find((x) => x.query === topic);
      return jsonResponse({
        topic,
        matches: t ? [{ key: t.key, title: t.query, text: `About ${t.query.toLowerCase()}.`, source: 'docs/PLAN.md#notes', score: 0.4 }] : [],
      });
    }
    const m = /^\/ports\/([^/]+)(?:\/(queue|forecast|wait-time|vessels))?$/.exec(path);
    const port = m ? PORTS[decodeURIComponent(m[1] ?? '').toLowerCase()] : undefined;
    if (m && !port) return jsonResponse({ detail: `no single port matches '${decodeURIComponent(m[1] ?? '')}'`, candidates: [] }, 404);
    if (port) {
      switch (m?.[2]) {
        case undefined:
          return jsonResponse({ ...port, freshness, recent_anomalies: [] });
        case 'queue':
          return jsonResponse({ ...queueResponse, port: port.port, key: port.key });
        case 'forecast':
          return jsonResponse(forecastFor(port, published));
        case 'wait-time':
          return jsonResponse(waitFor_(port, url, published));
        case 'vessels':
          return jsonResponse({ ...vessels, port: port.port });
      }
    }
    return jsonResponse({ detail: 'Not Found' }, 404);
  });
}

function renderAt(url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

async function page(name: string | RegExp) {
  return screen.findByRole('heading', { level: 1, name }, { timeout: 4000 });
}

function expectNoRenderErrors() {
  expect(screen.queryByText(/could not be shown/)).not.toBeInTheDocument();
}

let consoleError: MockInstance<typeof console.error>;
beforeEach(() => {
  consoleError = vi.spyOn(console, 'error');
});
afterEach(() => {
  const failures = consoleError.mock.calls.filter(([first]: unknown[]) => typeof first === 'string' && first.includes('failed to render'));
  expect(failures).toEqual([]);
});

describe('the age of the archive', () => {
  it.each(['/', '/ports/savannah', '/compare', '/alerts', '/advisor', '/methods'])('is in the head of %s, once', async (url) => {
    vi.stubGlobal('fetch', api(true));
    renderAt(url);
    const age = await screen.findByText(/636 days (old|ago)/, undefined, { timeout: 4000 });
    expect(age.closest('header, .page-head, .hero')).not.toBeNull();
    expect(age.closest('main')).not.toBeNull();
  });
});

describe.each([
  { label: 'current snapshot (forecasts, waits, flags and model cards unpublished)', published: false },
  { label: 'every output published', published: true },
])('routes: $label', ({ published }) => {
  beforeEach(() => {
    vi.stubGlobal('fetch', api(published));
  });

  it('overview', async () => {
    renderAt('/');
    await page('Ships waiting at US ports');
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expectNoRenderErrors();
  });

  it('port page with every panel', async () => {
    renderAt('/ports/savannah');
    await page('Savannah');
    const queue = await screen.findByRole('region', { name: 'Queue history' });
    await waitFor(() => expect(queue.querySelectorAll('.recharts-line').length).toBe(2));
    const forecast = screen.getByRole('region', { name: 'Forecast: ships waiting, 1 to 14 days ahead' });
    const wait = screen.getByRole('region', { name: 'Waiting-time estimate' });
    if (published) {
      await waitFor(() => expect(forecast).toHaveTextContent('rising'));
      expect(forecast.querySelector('.recharts-area')).not.toBeNull();
      expect(within(forecast).getByRole('region', { name: 'Backtest accuracy' })).toHaveTextContent('84%');
      await waitFor(() => expect(wait).toHaveTextContent('62%'));
      expect(wait).toHaveTextContent('31 h');
      expect(wait).toHaveTextContent('96 h (4.0 days)');
      expect(wait).toHaveTextContent('arriving at Savannah on Mar 19, 2025');
      const flagged = screen.getByRole('region', { name: 'Recent flagged periods' });
      await waitFor(() => expect(within(flagged).getAllByRole('listitem').length).toBeGreaterThan(0));
      expect(flagged).toHaveTextContent('Feb 3, 2025 to Feb 5, 2025 (3 days)');
    } else {
      await waitFor(() => expect(forecast).toHaveTextContent('No forecast is published for this port'));
      await waitFor(() => expect(wait).toHaveTextContent('Waiting-time model not published yet.'));
    }
    const ships = screen.getByRole('region', { name: 'Ships at the port in the last observed hour' });
    await waitFor(() => expect(within(ships).getByTestId('vessel-map')).toBeInTheDocument());
    expect(ships).toHaveTextContent('Mar 18, 2025, 23:00 UTC');
    // the remaining-wait columns, for the waiting ship only
    const list = within(ships).getByRole('region', { name: 'Ships at the port' });
    expect(list).toHaveTextContent('Chance of a berth within 24 h');
    expect(list).toHaveTextContent('40%');
    expect(list).toHaveTextContent('30 h');
    expect(screen.getByRole('region', { name: 'On the data date' })).toHaveTextContent('9.8');
    expectNoRenderErrors();
  });

  it('port alias redirects to the canonical slug', async () => {
    const router = renderAt('/ports/LA-LB');
    await page('Los Angeles-Long Beach');
    await waitFor(() => expect(router.state.location.pathname).toBe('/ports/los-angeles-long-beach'));
    expectNoRenderErrors();
  });

  it('unknown port', async () => {
    renderAt('/ports/atlantis');
    await page('No port matches “atlantis”');
    expectNoRenderErrors();
  });

  it('compare', async () => {
    renderAt('/compare?ports=savannah,charleston');
    await page('Compare ports');
    const table = await screen.findByRole('table', { name: /Figures for/ });
    expect(within(table).getByRole('link', { name: 'Savannah' })).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Charleston' })).toBeInTheDocument();
    expect(screen.getByText(/Fewest ships waiting on/)).toHaveTextContent('Charleston');
    const history = screen.getByRole('region', { name: 'History, overlaid' });
    await waitFor(() => expect(history.querySelectorAll('.recharts-line').length).toBe(2));
    expectNoRenderErrors();
  });

  it('alerts', async () => {
    renderAt('/alerts');
    await page('Alerts');
    if (published) {
      expect(await screen.findByText('Ships waiting were far above the usual level.')).toBeInTheDocument();
      expect(screen.getByText('Coincides with: Port closure for fog')).toBeInTheDocument();
      expect(screen.getByText(/^2 flagged periods \(4 days in all\)/)).toBeInTheDocument();
    } else {
      expect(await screen.findByText('Flagged periods are not published yet')).toBeInTheDocument();
    }
    expectNoRenderErrors();
  });

  it('advisor', async () => {
    renderAt('/advisor');
    await page('Advisor');
    expect(screen.getByLabelText('Your question')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /\?|\.$/ }).length).toBeGreaterThanOrEqual(4);
    expectNoRenderErrors();
  });

  it('methods', async () => {
    renderAt('/methods');
    await page('Methods and validation');
    const validationPanel = await screen.findByRole('region', { name: /^Validation/ });
    await waitFor(() => expect(validationPanel.querySelectorAll('figure').length).toBe(2));
    // three lines per port, plus the container-ship line where the snapshot has it (LA-LB here)
    expect(validationPanel.querySelectorAll('.recharts-line').length).toBe(7);
    const modelsPanel = screen.getByRole('region', { name: 'Model cards' });
    if (published) {
      await waitFor(() => expect(within(modelsPanel).getByText('Queue forecast')).toBeInTheDocument());
      expect(within(validationPanel).getByRole('region', { name: 'Agreement statistics' })).toBeInTheDocument();
    } else {
      await waitFor(() => expect(modelsPanel).toHaveTextContent('No model cards are published yet'));
    }
    expect(await screen.findByRole('heading', { level: 4, name: 'Ships waiting' })).toBeInTheDocument();
    expectNoRenderErrors();
  });

  it('unknown page', async () => {
    renderAt('/no-such-page');
    await page('Page not found');
    expectNoRenderErrors();
  });
});
