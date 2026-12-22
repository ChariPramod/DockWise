import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PortSummary, ValidationResponse, Vessel, VesselsResponse } from '../api/types';
import { aberdeen, albany, charleston, freshness, meta, portsResponse, savannah } from '../test/fixtures';
import { jsonResponse, mockApi, type Routes } from '../test/http';
import { renderPage } from '../test/render';
import OverviewPage from './OverviewPage';
import { orderWords, SORT_KEYS, SORTS, sortPorts } from './overview/sorting';

// Leaflet needs a layout engine. PortMap.test.tsx tests the national map with a stand-in for one.
vi.mock('../components/maps/PortMap', () => ({
  PortMap: ({ ports, region }: { ports: PortSummary[]; region: string | null }) => (
    <div data-testid="port-map">
      {ports.length} ports on the map of {region ?? 'all regions'}
    </div>
  ),
}));
vi.mock('../components/maps/BaseMap', () => ({ ChartMap: () => <div data-testid="hero-chart" /> }));

/** A window this wide, for the parts whose markup depends on it. */
function windowOf(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const least = /min-width: (\d+)px/.exec(query)?.[1];
    const most = /max-width: (\d+)px/.exec(query)?.[1];
    const matches = (least !== undefined || most !== undefined) && width >= Number(least ?? 0) && width <= Number(most ?? Infinity);
    return { matches, media: query, addEventListener: () => {}, removeEventListener: () => {} };
  });
}

const ship = (mmsi: number, state: string, at: Partial<Vessel> = {}): Vessel => ({
  mmsi, name: null, class: 'cargo', length_m: 200, state, port: 'Houston', lat: 29.2, lon: -94.6, ...at,
});
const vessels: VesselsResponse = {
  available: true,
  as_of_hour: '2025-03-18 23:00:00',
  count: 5,
  port: 'Houston',
  items: [ship(1, 'waiting'), ship(2, 'waiting'), ship(3, 'berth'), ship(4, 'idle'), ship(5, 'waiting', { lat: null, lon: null })],
  freshness,
};
const HOUSTON = '/ports/houston/vessels';
const noValidation = { available: false, series: [], agreement: [], freshness };
const noPeriods = { available: false, count: 0, total: 0, items: [], freshness };
const base: Routes = { '/meta': meta, '/ports': portsResponse, [HOUSTON]: vessels, '/validation': noValidation, '/anomalies': noPeriods };

const table = () => screen.findByRole('table', { name: /on Mar 18, 2025/ });
const bodyRows = () => within(screen.getByRole('table', { name: /on Mar 18, 2025/ })).getAllByRole('row').slice(1);
/** Ports like those of the API, more than a first view of the list shows. */
const many = (count: number, more: Partial<PortSummary> = {}) =>
  Array.from({ length: count }, (_, i): PortSummary => ({ ...savannah, port: `Port ${i}`, key: `Port ${i}`, slug: `port-${i}`, waiting: 100 - i, ...more }));

beforeEach(() => windowOf(1440));

describe('top of the overview', () => {
  it('says what is counted, from which day, and how old that is', async () => {
    mockApi(base);
    renderPage(<OverviewPage />);
    const head = await screen.findByRole('banner');
    await waitFor(() => expect(head).toHaveTextContent('Counted at 79 monitored ports'));
    expect(within(head).getByRole('heading', { level: 1, name: 'Ships waiting at US ports' })).toBeInTheDocument();
    expect(head).toHaveTextContent('Data date March 18, 2025, the latest day in the archive, 636 days ago');
    expect(within(head).getByRole('link', { name: 'See the map' })).toHaveAttribute('href', '#map');
    expect(within(head).getByRole('link', { name: 'Compare ports' })).toHaveAttribute('href', '/compare');
  });

  it('counts the ships that are on its map, with their hour', async () => {
    mockApi(base);
    renderPage(<OverviewPage />);
    // The third waiting ship has no position, so it is no dot.
    expect(await screen.findByText('ships waiting for Houston')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('2 ships waiting for Houston at 23:00 UTC on Mar 18, 2025');
    expect(screen.getByRole('region', { name: 'Map of the waters off Houston with 2 ships waiting and 1 at berth' })).toBeInTheDocument();
    const key = within(screen.getByRole('list', { name: 'Map key' })).getAllByRole('listitem');
    expect(key.map((item) => item.textContent)).toEqual(['2 waiting', '1 at berth', '1 idle for over 30 days', 'Charted anchorage']);
  });

  it('has a key without counts on a phone, where the map shows only a part', async () => {
    windowOf(390);
    mockApi(base);
    renderPage(<OverviewPage />);
    await screen.findByText('ships waiting for Houston');
    const key = within(screen.getByRole('list', { name: 'Map key' })).getAllByRole('listitem');
    expect(key.map((item) => item.textContent)).toEqual(['Ship waiting', 'Charted anchorage', 'Idle for over 30 days']);
  });

  it('gives no count without a list of ships', async () => {
    const none: VesselsResponse = { ...vessels, available: false, reason: 'no ship list', items: [], count: 0, as_of_hour: null };
    mockApi({ ...base, [HOUSTON]: none });
    renderPage(<OverviewPage />);
    expect(await screen.findByText('The data has no ship positions for Houston.')).toBeInTheDocument();
    expect(screen.getByRole('banner')).not.toHaveTextContent(/\d+ ships? waiting for Houston|0 waiting/);
    expect(screen.getByRole('list', { name: 'Map key' })).toHaveTextContent(/^Charted anchorage$/);
  });

  it('fails alone when only the list of ships fails', async () => {
    mockApi({ ...base, [HOUSTON]: () => jsonResponse({ detail: 'broken' }, 500) });
    renderPage(<OverviewPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('The ships waiting for Houston could not be loaded.');
    expect(await table()).toBeInTheDocument();
  });

  it('says so when the data date is unknown, and keeps the figures', async () => {
    mockApi({ ...base, '/meta': () => jsonResponse({ detail: 'broken' }, 500) });
    renderPage(<OverviewPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Data date unknown');
    expect(screen.getByRole('banner')).toHaveTextContent('Counted at the monitored ports');
    expect(screen.getByRole('banner')).not.toHaveTextContent('days ago');
    expect(await table()).toBeInTheDocument();
  });

  it('shows words, not zeros or dashes, while it loads', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    const { container } = renderPage(<OverviewPage />);
    const words = screen.getAllByRole('status').map((status) => status.textContent);
    expect(words).toEqual(expect.arrayContaining(['Loading the ships waiting for Houston…', 'Loading each port’s status…', 'Loading the map…']));
    expect(screen.getByRole('banner')).toHaveTextContent('Data date Loading…');
    expect(screen.getByRole('banner')).toHaveTextContent('Counted at the monitored ports');
    expect(container).not.toHaveTextContent(/\d+ (port|ship)|Not available/);
  });
});

describe('status panel', () => {
  it('counts ports by the status the API sent, with ports lacking one kept apart', async () => {
    mockApi(base);
    renderPage(<OverviewPage />);
    const counts = await screen.findByRole('list', { name: 'Ports by status' });
    expect(within(counts).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['1 High', '1 Elevated', '1 Normal', '1 No status']);
  });

  it('shows each port with status High and its change against normal', async () => {
    mockApi(base);
    renderPage(<OverviewPage />);
    const high = await screen.findByRole('list', { name: 'Ports with status High' });
    expect(within(high).getByRole('link', { name: 'Charleston' })).toHaveAttribute('href', '/ports/charleston');
    expect(high).toHaveTextContent('+54% against normal');
    expect(high).not.toHaveTextContent('Savannah');
  });

  it('says so when no port is High', async () => {
    mockApi({ ...base, '/ports': { ...portsResponse, count: 1, ports: [savannah] } });
    renderPage(<OverviewPage />);
    expect(await screen.findByText('No port was High on this date.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Ports by status' })).toHaveTextContent('0 High');
    expect(screen.queryByRole('list', { name: 'Ports with status High' })).toBeNull();
  });

  it('shows four of many High ports, and the rest on top of the table', async () => {
    const user = userEvent.setup();
    const ports = [...many(6, { status: 'high' }), ...many(20).map((port) => ({ ...port, slug: `calm-${port.slug}`, waiting: 500 }))];
    mockApi({ ...base, '/ports': { ...portsResponse, count: ports.length, ports } });
    renderPage(<OverviewPage />);
    const high = await screen.findByRole('list', { name: 'Ports with status High' });
    expect(within(high).getAllByRole('listitem')).toHaveLength(4);
    await table();
    await user.click(screen.getByRole('button', { name: 'All 6 ports with status High' }));
    expect(screen.getByRole('columnheader', { name: 'Status' })).toHaveAttribute('aria-sort', 'descending');
    for (const row of bodyRows().slice(0, 6)) expect(within(row).getByText('High')).toBeInTheDocument();
  });
});

describe('port table', () => {
  it('shows every monitored port with the figures and the status the API sent', async () => {
    mockApi(base);
    renderPage(<OverviewPage />);
    await table();
    const rows = bodyRows();
    // Most ships waiting first, missing figures last.
    expect(rows.map((row) => within(row).getByRole('link').textContent)).toEqual(['Savannah', 'Charleston', 'Aberdeen', 'Albany']);
    const [first, second, third] = rows as [HTMLElement, HTMLElement, HTMLElement];
    expect(within(second).getByRole('link')).toHaveAttribute('href', '/ports/charleston');
    expect(within(second).getByText('High')).toBeInTheDocument();
    expect(within(second).getByText('5.5')).toBeInTheDocument();
    expect(within(second).getByText('+54%')).toBeInTheDocument();
    expect(within(first).getByText('Normal')).toBeInTheDocument();
    expect(within(first).getByText('−14%')).toBeInTheDocument();
    expect(within(third).getByText('Elevated')).toBeInTheDocument();
    expect(await screen.findByTestId('port-map')).toHaveTextContent('4 ports on the map of all regions');
  });

  it('has a dash with its reason for a missing figure, never a zero or a calm port', async () => {
    const user = userEvent.setup();
    const quiet: PortSummary = { ...savannah, port: 'Quiet', slug: 'quiet', waiting: 0.1, vs_normal_pct: null, normal: { ...savannah.normal, waiting_mean: 0.1 } as PortSummary['normal'] };
    mockApi({ ...base, '/ports': { ...portsResponse, ports: [...portsResponse.ports, quiet] } });
    renderPage(<OverviewPage />);
    await table();
    const row = (name: string) => bodyRows().find((r) => within(r).queryByRole('link', { name })) as HTMLElement;
    expect(within(row('Albany')).getByText('No status')).toBeInTheDocument();
    expect(within(row('Albany')).queryByText('Normal')).not.toBeInTheDocument();
    expect(within(row('Albany')).queryByText('0.0')).not.toBeInTheDocument();
    // Ships waiting, at berth, change and difference from normal.
    expect(within(row('Albany')).getAllByRole('button', { name: /not available/i })).toHaveLength(4);
    const dashes = within(row('Quiet')).getAllByRole('button', { name: /not available/i });
    await user.click(dashes.at(-1) as HTMLElement);
    expect(await screen.findByText(/under 0\.5 ships/)).toBeVisible();
  });

  it('sorts by a column and says so', async () => {
    mockApi(base);
    const user = userEvent.setup();
    renderPage(<OverviewPage />);
    await table();
    expect(screen.getByRole('columnheader', { name: 'Ships waiting' })).toHaveAttribute('aria-sort', 'descending');
    await user.click(screen.getByRole('button', { name: 'Port' }));
    expect(screen.getByRole('columnheader', { name: 'Port' })).toHaveAttribute('aria-sort', 'ascending');
    expect(bodyRows()[0]).toHaveTextContent('Aberdeen');
    await user.click(screen.getByRole('button', { name: 'Port' }));
    expect(screen.getByRole('columnheader', { name: 'Port' })).toHaveAttribute('aria-sort', 'descending');
    expect(bodyRows()[0]).toHaveTextContent('Savannah');
  });

  it('shows the first twelve ports and folds out the rest', async () => {
    const user = userEvent.setup();
    mockApi({ ...base, '/ports': { ...portsResponse, count: 30, ports: many(30) } });
    renderPage(<OverviewPage />);
    await table();
    expect(bodyRows()).toHaveLength(12);
    expect(screen.getByText('Top 12 by ships waiting')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all 30 ports' }));
    expect(bodyRows()).toHaveLength(30);
    await user.click(screen.getByRole('button', { name: 'Show the first 12' }));
    expect(bodyRows()).toHaveLength(12);
  });

  it('is a list on a phone, with the reasons under the dashes and an order to choose', async () => {
    windowOf(390);
    const user = userEvent.setup();
    mockApi(base);
    renderPage(<OverviewPage />);
    const list = await screen.findByRole('list', { name: 'Ports with the longest queues' });
    expect(within(list).getAllByRole('link').map((link) => link.textContent)).toEqual(['Savannah', 'Charleston', 'Aberdeen', 'Albany']);
    const albanyRow = within(list).getByRole('link', { name: 'Albany' }).closest('li') as HTMLElement;
    expect(albanyRow).toHaveTextContent('No figure for this port on the data date');
    expect(albanyRow).toHaveTextContent('Normal level under 0.5 ships');
    await user.selectOptions(screen.getByLabelText('Sort by'), 'Port, A to Z');
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Monitored ports' })).getAllByRole('link')[0]).toHaveTextContent('Aberdeen'));
    expect(screen.queryByRole('columnheader', { name: 'Port' })).toBeNull();
  });
});

describe('regions', () => {
  it('come from the URL and the control, for the map and the table', async () => {
    mockApi(base);
    const user = userEvent.setup();
    const { router } = renderPage(<OverviewPage />, { url: '/?region=West%20Coast' });
    await table();
    expect(bodyRows()).toHaveLength(1);
    expect(await screen.findByTestId('port-map')).toHaveTextContent('1 ports on the map of West Coast');
    expect(screen.getByRole('heading', { name: 'West Coast ports with the longest queues' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'All 4' }));
    await waitFor(() => expect(bodyRows()).toHaveLength(4));
    expect(router.state.location.search).toBe('');
    await user.click(screen.getByRole('button', { name: 'East Coast 3' }));
    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(router.state.location.search).toBe('?region=East+Coast');
    // The panel is about the whole country.
    expect(screen.getByRole('list', { name: 'Ports by status' })).toHaveTextContent('1 Elevated');
  });

  it('is a list to choose from on a phone', async () => {
    windowOf(390);
    mockApi(base);
    const user = userEvent.setup();
    renderPage(<OverviewPage />);
    await screen.findByRole('list', { name: 'Ports with the longest queues' });
    await user.selectOptions(screen.getByLabelText('Region, for the map and the list'), 'West Coast');
    expect(within(await screen.findByRole('list', { name: /^West Coast ports/ })).getAllByRole('link')).toHaveLength(1);
  });

  it('shows all of them for one that is unknown, and says so', async () => {
    mockApi(base);
    renderPage(<OverviewPage />, { url: '/?region=Atlantis' });
    await table();
    expect(bodyRows()).toHaveLength(4);
    expect(screen.getByText(/No monitored ports are in “Atlantis”/)).toBeInTheDocument();
  });
});

describe('official count and other pages', () => {
  const point = (date: string, bts: number, ais: number) => ({ port: 'Savannah', segment: 'Savannah, held-out period', date, bts_awaiting_berth: bts, waiting_container_mean: ais });
  const row = (segment: string) => ({ segment, measure: 'waiting_container_mean', pearson: 0.945, within_2: 0.966, official_mean: 4.2, ais_mean: 4.44 });
  const validation = {
    available: true,
    series: [point('2024-01-03', 5, 5.2), point('2025-03-12', 4, 4.4), { ...point('2023-01-04', 9, 9), segment: 'Savannah, tuning period' }],
    agreement: [row('Savannah awaiting berth, held-out period'), row('All U.S. ports awaiting berth, held-out period')],
    freshness,
  } as unknown as ValidationResponse;

  it('gives the agreement of the dates that set no rule', async () => {
    mockApi({ ...base, '/validation': validation });
    renderPage(<OverviewPage />);
    const results = await screen.findByRole('list', { name: 'How well the two counts agree' });
    expect(within(results).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Correlation at Savannah0.941 would mean the two counts always move together.',
      'Dates within 2 ships at Savannah97%The official mean is 4.2 ships and ours is 4.4.',
      'Correlation for all US ports0.94Same dates. The official mean is 4.2 ships and ours is 4.4.',
    ]);
    expect(await screen.findByText(/on 2 dates, January 2024 to March 2025\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'How we checked' })).toHaveAttribute('href', '/methods#validation');
  });

  it('leaves the figures out when their rows are not there', async () => {
    mockApi({ ...base, '/validation': { ...validation, agreement: [] } });
    renderPage(<OverviewPage />);
    expect(await screen.findByText(/on 2 dates/)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'How well the two counts agree' })).toBeNull();
  });

  it('fails alone', async () => {
    mockApi({ ...base, '/validation': () => jsonResponse({ detail: 'broken' }, 500) });
    renderPage(<OverviewPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('The comparison could not be loaded');
    expect(await table()).toBeInTheDocument();
  });

  it('leads to the four other pages', async () => {
    mockApi(base);
    renderPage(<OverviewPage />);
    for (const [name, href] of [['Compare ports', '/compare'], ['Check the alerts', '/alerts'], ['Ask the advisor', '/advisor'], ['Read the methods', '/methods']] as const) {
      expect(within(screen.getByRole('region', { name: 'Go further than one day' })).getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });
});

describe('when the port list fails', () => {
  it('shows an error, not an empty or calm map, when no snapshot is published (503)', async () => {
    mockApi({ ...base, '/ports': () => jsonResponse({ detail: 'no serving snapshot at data/serving/current' }, 503) });
    renderPage(<OverviewPage />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The port figures could not be loaded');
    expect(alert).toHaveTextContent('No data snapshot is published');
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByTestId('port-map')).not.toBeInTheDocument();
    expect(screen.queryByText('Normal')).not.toBeInTheDocument();
    // The button would lead to a map that is not there.
    expect(screen.queryByRole('link', { name: 'See the map' })).toBeNull();
  });

  it('shows one panel and the plain title when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    renderPage(<OverviewPage />);
    expect(await screen.findByRole('heading', { name: 'Cannot reach the DockWise API' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Ships waiting at US ports' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See the map' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Map key' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Go further than one day' })).toBeNull();
  });
});

describe('sortPorts', () => {
  const ports = [savannah, charleston, aberdeen, albany];
  it('keeps ports without a figure last in either direction', () => {
    expect(sortPorts(ports, 'waiting', -1).map((p) => p.slug)).toEqual(['savannah', 'charleston', 'aberdeen', 'albany']);
    expect(sortPorts(ports, 'waiting', 1).map((p) => p.slug)).toEqual(['aberdeen', 'charleston', 'savannah', 'albany']);
  });
  it('sorts status by severity, not alphabetically', () => {
    expect(sortPorts(ports, 'status', -1).map((p) => p.slug)).toEqual(['charleston', 'aberdeen', 'savannah', 'albany']);
  });
  it('has words for both directions of every column', () => {
    const words = SORT_KEYS.flatMap((key) => ([1, -1] as const).map((dir) => `${SORTS[key].label}, ${orderWords({ key, dir })}`));
    expect(new Set(words).size).toBe(2 * SORT_KEYS.length);
  });
});
