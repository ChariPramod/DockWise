import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PortSummary } from '../api/types';
import { aberdeen, albany, charleston, meta, portsResponse, savannah } from '../test/fixtures';
import { jsonResponse, mockApi } from '../test/http';
import { renderPage } from '../test/render';
import OverviewPage, { sortPorts } from './OverviewPage';

// Leaflet needs a real layout engine; the map gets its own manual check in a browser.
vi.mock('../components/maps/PortMap', () => ({
  PortMap: ({ ports }: { ports: PortSummary[] }) => <div data-testid="port-map">{ports.length} ports on the map</div>,
}));

function bodyRows() {
  const table = screen.getByRole('table');
  return within(table).getAllByRole('row').slice(1);
}

describe('OverviewPage', () => {
  it('shows every monitored port with the status the API sent', async () => {
    mockApi({ '/ports': portsResponse });
    renderPage(<OverviewPage />);

    expect(await screen.findByRole('table')).toBeInTheDocument();
    const rows = bodyRows();
    expect(rows).toHaveLength(4);
    // Default order: most ships waiting first, missing figures last.
    expect(rows.map((r) => within(r).getByRole('rowheader').textContent)).toEqual([
      expect.stringContaining('Savannah'),
      expect.stringContaining('Charleston'),
      expect.stringContaining('Aberdeen'),
      expect.stringContaining('Albany'),
    ]);

    const charlestonRow = rows[1] as HTMLElement;
    expect(within(charlestonRow).getByText('High')).toBeInTheDocument();
    expect(within(charlestonRow).getByText('5.5')).toBeInTheDocument();
    expect(within(charlestonRow).getByText('+54%')).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText('Normal')).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText('−14%')).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByText('Elevated')).toBeInTheDocument();

    expect(screen.getByTestId('port-map')).toHaveTextContent('4 ports on the map');
    expect(screen.getAllByText('Mar 18, 2025').length).toBeGreaterThan(0);
  });

  it('shows missing figures as "not available", never as zero or as a calm port', async () => {
    mockApi({ '/ports': portsResponse });
    renderPage(<OverviewPage />);
    await screen.findByRole('table');

    const albanyRow = bodyRows().find((r) => r.textContent?.includes('Albany')) as HTMLElement;
    expect(albanyRow).toBeDefined();
    expect(within(albanyRow).getByText('No status')).toBeInTheDocument();
    expect(within(albanyRow).queryByText('Normal')).not.toBeInTheDocument();
    expect(within(albanyRow).queryByText('0.0')).not.toBeInTheDocument();
    expect(within(albanyRow).getAllByText(/^Not available/).length).toBeGreaterThanOrEqual(4);

    // The change vs the prior 7 days is null for every port in this snapshot.
    const savannahRow = bodyRows()[0] as HTMLElement;
    expect(within(savannahRow).getByText('Not available: needs sampled days in both 7-day windows')).toBeInTheDocument();
  });

  it('counts ports by status from the API, with ports lacking a status kept apart', async () => {
    mockApi({ '/ports': portsResponse });
    renderPage(<OverviewPage />);
    const tiles = await screen.findByRole('list', { name: 'Ports by status' });
    const text = (label: string) => within(tiles).getByText(label).closest('li')?.textContent;
    expect(text('High')).toContain('1');
    expect(text('Elevated')).toContain('1');
    expect(text('Normal')).toContain('1');
    expect(text('No status')).toContain('1');
  });

  it('filters by region from the URL and the select', async () => {
    mockApi({ '/ports': portsResponse });
    const user = userEvent.setup();
    const { router } = renderPage(<OverviewPage />, { url: '/?region=West%20Coast' });
    await screen.findByRole('table');
    expect(bodyRows()).toHaveLength(1);
    expect(screen.getByTestId('port-map')).toHaveTextContent('1 ports on the map');

    await user.selectOptions(screen.getByLabelText('Region'), '');
    await waitFor(() => expect(bodyRows()).toHaveLength(4));
    expect(router.state.location.search).toBe('');
  });

  it('sorts by a column and announces the order', async () => {
    mockApi({ '/ports': portsResponse });
    const user = userEvent.setup();
    renderPage(<OverviewPage />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: /^Port/ }));
    const header = screen.getByRole('columnheader', { name: /^Port/ });
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    expect(bodyRows()[0]).toHaveTextContent('Aberdeen');
  });

  it('shows an error, not an empty or calm map, when no snapshot is published (503)', async () => {
    mockApi({ '/meta': meta, '/ports': () => jsonResponse({ detail: 'no serving snapshot at data/serving/current' }, 503) });
    renderPage(<OverviewPage />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Port figures could not be loaded');
    expect(alert).toHaveTextContent('No data snapshot is published');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByTestId('port-map')).not.toBeInTheDocument();
    expect(screen.queryByText('Normal')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('shows an error when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    renderPage(<OverviewPage />);
    expect(await screen.findByText(/Cannot reach the DockWise API/)).toBeInTheDocument();
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain('Data date unknown');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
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
});
