import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnomaliesResponse, Anomaly, PortSummary } from '../api/types';
import { charleston, freshness, meta, portsResponse, savannah } from '../test/fixtures';
import { jsonResponse, mockApi } from '../test/http';
import { renderPage } from '../test/render';
import AlertsPage from './AlertsPage';

const laLb: PortSummary = {
  ...savannah,
  port: 'Los Angeles-Long Beach',
  key: 'Los Angeles-Long Beach',
  slug: 'los-angeles-long-beach',
  locode: 'USLAX',
  region: 'West Coast',
};
const ports = { ...portsResponse, count: portsResponse.ports.length + 1, ports: [...portsResponse.ports, laLb] };

function period(port: PortSummary, date: string, extra: Partial<Anomaly> = {}): Anomaly {
  return {
    port: port.port,
    key: port.key,
    date,
    end_date: date,
    peak_date: date,
    days: 1,
    kind: 'queue_above_95th_percentile',
    score: 2.0,
    observed: 19.6,
    expected: 18.5,
    explanation: 'ships waiting reached 19.6, above the 95th percentile of the previous 365 days (18.5)',
    event: null,
    ...extra,
  };
}

/** Answers like the API: filtered, newest first, cut by `limit` and `offset`, with the full count. */
function answers(items: Anomaly[], delay?: (url: URL) => Promise<void> | undefined) {
  return async (url: URL) => {
    await delay?.(url);
    const q = url.searchParams;
    const port = ports.ports.find((p) => p.slug === q.get('port'));
    if (q.get('port') && !port) return jsonResponse({ detail: `no single port matches '${q.get('port')}'`, candidates: ['Savannah', 'Charleston'] }, 404);
    const fits = items.filter(
      (a) =>
        (!port || a.key === port.key) &&
        (!q.get('region') || ports.ports.find((p) => p.key === a.key)?.region === q.get('region')) &&
        (!q.get('since') || a.end_date >= (q.get('since') ?? '')),
    );
    const from = Number(q.get('offset') ?? 0);
    const page = fits.slice(from, from + Number(q.get('limit') ?? 100));
    return jsonResponse({ count: page.length, total: fits.length, port: port?.port ?? null, items: page, available: true, freshness } satisfies AnomaliesResponse);
  };
}

function Address() {
  const { pathname, search } = useLocation();
  return <output aria-label="Address">{pathname + search}</output>;
}

function open(url: string, anomalies: Parameters<typeof mockApi>[0][string]) {
  const fetchMock = mockApi({ '/meta': meta, '/ports': ports, '/anomalies': anomalies });
  renderPage(
    <>
      <AlertsPage />
      <Address />
    </>,
    { path: '/alerts', url },
  );
  return {
    asked: () => fetchMock.mock.calls.map(([u]) => new URL(String(u), 'http://localhost')).filter((u) => u.pathname.endsWith('/anomalies')),
  };
}

const address = () => screen.getByLabelText('Address').textContent;
const list = () => screen.getByRole('region', { name: 'Flagged periods' });
const summary = () => within(list()).getByText(/^Showing/);
const rows = (month: string) => within(within(list()).getByRole('list', { name: month })).getAllByRole('listitem');

/** Two full pages: 60 periods in September, 80 in August, 5 in July 2026. */
const many = [
  ...Array.from({ length: 60 }, (_, i) => period(i % 2 ? savannah : charleston, `2026-09-${String(30 - Math.floor(i / 2)).padStart(2, '0')}`)),
  ...Array.from({ length: 80 }, (_, i) => period(i % 2 ? savannah : laLb, `2026-08-${String(31 - Math.floor(i / 3)).padStart(2, '0')}`)),
  ...Array.from({ length: 5 }, (_, i) => period(charleston, `2026-07-${20 - i}`, i === 0 ? { event: 'Port closure for fog' } : {})),
].map((a, i) => ({ ...a, score: i, kind: a.kind }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AlertsPage', () => {
  it('shows the first months and says how many there are in all', async () => {
    const { asked } = open('/alerts', answers(many));
    expect(await within(await screen.findByRole('region', { name: 'Flagged periods' })).findByText('Showing 14 of 145, at all ports')).toBeInTheDocument();
    expect(rows('September 2026')).toHaveLength(10);
    expect(rows('August 2026')).toHaveLength(4);
    expect(list()).toHaveTextContent('60 periods, the newest 10 shown.');
    // August may go on in the next page, so no count is given.
    expect(list()).toHaveTextContent('The newest 4 shown.');
    expect(asked().every((u) => u.searchParams.get('limit') === '100')).toBe(true);
    // The examples above the list and the list share one request.
    expect(asked()).toHaveLength(1);
  });

  it('opens the rest of a month in place and moves the focus to the first new row', async () => {
    const user = userEvent.setup();
    open('/alerts', answers(many));
    await user.click(await screen.findByRole('button', { name: 'Show 50 more in September' }));
    expect(rows('September 2026')).toHaveLength(60);
    expect(within(rows('September 2026')[10]!).getByRole('link')).toHaveFocus();
    expect(screen.queryByRole('button', { name: /in September/ })).not.toBeInTheDocument();
    expect(summary()).toHaveTextContent('Showing 64 of 145, at all ports');
  });

  it('moves the focus once: it stays on the filter when the reader comes back to a longer list', async () => {
    const user = userEvent.setup();
    open('/alerts', answers(many));
    await user.click(await screen.findByRole('button', { name: 'Show 50 more in September' }));
    const region = screen.getByLabelText('Region');
    await user.selectOptions(region, 'West Coast');
    await waitFor(() => expect(summary()).toHaveTextContent('at West Coast ports'));
    await user.selectOptions(region, '');
    await waitFor(() => expect(rows('September 2026')).toHaveLength(60));
    expect(region).toHaveFocus();
  });

  it('asks for older periods, keeps the rows meanwhile, and says when all are shown', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const user = userEvent.setup();
    const { asked } = open('/alerts', answers(many, (url) => (url.searchParams.get('offset') === '100' ? held : undefined)));
    await user.click(await screen.findByRole('button', { name: 'Show more' }));

    expect(await screen.findByRole('button', { name: 'Loading older periods' })).toHaveAttribute('aria-disabled', 'true');
    expect(rows('August 2026')).toHaveLength(4);
    release();

    await waitFor(() => expect(rows('August 2026')).toHaveLength(80));
    expect(within(rows('August 2026')[4]!).getByRole('link')).toHaveFocus();
    expect(asked()).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(rows('July 2026')).toHaveLength(5);
    expect(list()).toHaveTextContent('5 periods. 1 coincides with a listed event.');
    await user.click(screen.getByRole('button', { name: /in September/ }));
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    expect(list()).toHaveTextContent('All 145 flagged periods are shown.');
  });

  it('keeps the rows when older periods do not load, and tries again', async () => {
    let fail = true;
    const user = userEvent.setup();
    open('/alerts', async (url: URL) =>
      url.searchParams.get('offset') === '100' && fail ? jsonResponse({ detail: 'broken' }, 500) : answers(many)(url),
    );
    await user.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Older periods could not be loaded');
    expect(rows('September 2026')).toHaveLength(10);
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(rows('August 2026')).toHaveLength(80));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the filters in the address and sends them to the API', async () => {
    const user = userEvent.setup();
    const { asked } = open('/alerts?port=savannah&since=2024-09-01', answers(many));
    expect(await within(list()).findByText(/^Showing/)).toHaveTextContent('at Savannah, under way on or after Sep 1, 2024');
    expect(screen.getByLabelText('Port')).toHaveValue('savannah');

    // A region without the chosen port puts the port back to all ports, and the list keeps only its own.
    await user.selectOptions(screen.getByLabelText('Region'), 'West Coast');
    expect(address()).toBe('/alerts?region=West+Coast&since=2024-09-01');
    expect(within(screen.getByLabelText('Port')).getAllByRole('option').map((o) => o.textContent)).toEqual(['All ports', 'Aberdeen', 'Los Angeles-Long Beach']);
    await waitFor(() => expect(summary()).toHaveTextContent('at West Coast ports, under way on or after Sep 1, 2024'));
    const last = asked().at(-1)!.searchParams;
    expect([last.get('port'), last.get('region'), last.get('since')]).toEqual([null, 'West Coast', '2024-09-01']);

    await user.click(screen.getByRole('link', { name: 'Clear filters' }));
    expect(address()).toBe('/alerts');
    expect(screen.queryByRole('link', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('offers only regions with a monitored port', async () => {
    open('/alerts', answers(many));
    await screen.findByRole('option', { name: 'Savannah' });
    const regions = new Set(ports.ports.filter((p) => p.monitored).map((p) => p.region));
    expect(within(screen.getByLabelText('Region')).getAllByRole('option')).toHaveLength(regions.size + 1);
  });

  it('waits for a whole date inside the data before it filters', async () => {
    open('/alerts', answers(many));
    await screen.findByRole('option', { name: 'Savannah' });
    const field = screen.getByLabelText('Under way on or after');
    await waitFor(() => expect(field).toHaveAttribute('max', meta.as_of));
    expect(field).toHaveAttribute('min', meta.first_day);
    fireEvent.change(field, { target: { value: '0002-02-01' } });
    expect(address()).toBe('/alerts');
    fireEvent.change(field, { target: { value: '2025-02-01' } });
    expect(address()).toBe('/alerts?since=2025-02-01');
    fireEvent.change(field, { target: { value: '' } });
    expect(address()).toBe('/alerts');
  });

  it('says only that nothing is flagged when no period matches, never that the queue was usual', async () => {
    open('/alerts?port=savannah&since=2026-09-08', answers([period(laLb, '2026-09-07')]));
    expect(await screen.findByText('No flagged periods match')).toBeInTheDocument();
    expect(screen.getByText(/^No flagged period at Savannah/)).toHaveTextContent(
      'No flagged period at Savannah was under way on or after Sep 8, 2026.',
    );
    expect(screen.queryByText(/usual range/)).not.toBeInTheDocument();
  });

  it('names the likely ports for one it does not know', async () => {
    open('/alerts?port=savanna', answers(many));
    expect(await screen.findByText('No port matches “savanna”')).toBeInTheDocument();
    expect(list()).toHaveTextContent('Did you mean: Savannah, Charleston?');
    expect(screen.getByRole('link', { name: 'Show flagged periods for all ports' })).toHaveAttribute('href', '/alerts');
  });

  it('says that the periods are not published, which is not the same as none', async () => {
    open('/alerts', { count: 0, total: 0, items: [], available: false, freshness });
    expect(await screen.findByText('Flagged periods are not published yet')).toBeInTheDocument();
    expect(screen.queryByText(/No flagged periods/)).not.toBeInTheDocument();
  });

  it('shows a loading state, never the previous port’s flags, while another port loads', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const items = [period(savannah, '2026-08-21'), period(charleston, '2026-07-01')];
    const user = userEvent.setup();
    open('/alerts?port=charleston', answers(items, (url) => (url.searchParams.get('port') === 'savannah' ? held : undefined)));
    expect(await within(list()).findByRole('link', { name: 'Charleston' })).toHaveAttribute('href', '/ports/charleston');

    await user.selectOptions(screen.getByLabelText('Port'), 'savannah');
    expect(within(list()).getByText(/^Loading the flagged periods/)).toBeInTheDocument();
    expect(within(list()).queryByRole('link', { name: 'Charleston' })).not.toBeInTheDocument();

    release();
    expect(await within(list()).findByRole('link', { name: 'Savannah' })).toBeInTheDocument();
  });

  it('is a table with named columns where there is room', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    open(
      '/alerts',
      answers([
        period(laLb, '2026-09-07', { end_date: '2026-09-08', peak_date: '2026-09-08', days: 2 }),
        period(charleston, '2026-09-01', { kind: 'berth_activity_drop', observed: 0.4, expected: 3.1, explanation: 'unusually few ships at berth', event: 'Port closure for fog' }),
      ]),
    );
    const table = await screen.findByRole('table', { name: 'Flagged periods, newest first' });
    expect(within(table).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Flagged period', 'Port', 'Peak', 'Threshold', 'Coincides with']);
    const cells = within(within(table).getByRole('row', { name: /Los Angeles/ })).getAllByRole('cell');
    expect(cells.map((c) => c.textContent)).toEqual(['Sep 7 to 8, 20262 days, peak on Sep 8', '19.6', '18.5', 'No listed event']);
    // A kind without a threshold: its figures are not a peak and a limit.
    const drop = within(table).getByRole('row', { name: /Charleston/ });
    expect(drop).toHaveTextContent('Unusually few ships at berth. Coincides with Port closure for fog.');
    expect(drop).not.toHaveTextContent('3.1');
  });
});

describe('How to read a flag', () => {
  const guide = () => screen.findByRole('region', { name: 'How to read a flag' });

  it('takes its examples from the data, whatever the filters are', async () => {
    const normal = ports.ports.find((p) => p.status === 'normal')!;
    open(
      '/alerts?port=charleston',
      answers([
        period(charleston, '2025-03-10'),
        period(normal, '2025-02-04', { end_date: '2025-02-09', days: 6 }),
        period(charleston, '2025-01-21', { event: 'Port closure for fog' }),
      ]),
    );
    const region = await guide();
    expect(await within(region).findByText('Coincides with Port closure for fog')).toBeInTheDocument();
    await waitFor(() =>
      expect(region).toHaveTextContent(`${normal.port} was flagged from February 4 to 9, and its status on March 18 is normal, with ${normal.waiting} ships waiting.`),
    );
  });

  it('leaves the second example out when no port fits it', async () => {
    open('/alerts', answers([period(charleston, '2025-03-10')]));
    const region = await guide();
    expect(await within(region).findByText('Charleston')).toBeInTheDocument();
    expect(region).toHaveTextContent('Status describes the data date only.');
    expect(region).not.toHaveTextContent('was flagged from');
  });
});
