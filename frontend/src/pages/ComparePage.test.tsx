import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { CompareResponse, CompareRow, PortSummary } from '../api/types';
import { aberdeen, charleston, compareResponse, freshness, meta, portsResponse, queueResponse, savannah } from '../test/fixtures';
import { jsonResponse, mockApi, type Routes } from '../test/http';
import { renderPage } from '../test/render';
import { MAX_PORTS, pairRows, parseSelection } from './compare/selection';
import ComparePage from './ComparePage';

describe('parseSelection', () => {
  it('trims, drops empties and duplicates, and keeps at most four ports', () => {
    expect(parseSelection(' savannah, ,charleston,savannah ')).toEqual(['savannah', 'charleston']);
    expect(parseSelection('a,b,c,d,e')).toHaveLength(MAX_PORTS);
    expect(parseSelection(null)).toEqual([]);
  });
});

describe('pairRows', () => {
  const withMiss = { ...compareResponse, not_found: [{ query: 'atlantis', candidates: [] }] };

  it('pairs rows with the ports asked for by slug, key, name or LOCODE, skipping names the API could not match', () => {
    const paired = pairRows(['USSAV', 'atlantis', 'charleston'], withMiss, true);
    expect(paired.get('USSAV')?.slug).toBe('savannah');
    expect(paired.get('charleston')?.slug).toBe('charleston');
    expect(paired.has('atlantis')).toBe(false);
  });

  it('pairs other names the API resolved by position, only when the rows answer this selection', () => {
    expect(pairRows(['SAV', 'atlantis', 'Charleston'], withMiss, true).get('SAV')?.slug).toBe('savannah');
    const stale = pairRows(['SAV', 'atlantis', 'Charleston'], withMiss, false);
    expect(stale.has('SAV')).toBe(false);
    expect(stale.get('Charleston')?.slug).toBe('charleston');
  });

  it('never pairs a row from another selection with a different port', () => {
    // The rows for savannah,charleston, still on screen after Savannah was removed.
    expect(pairRows(['charleston'], compareResponse).get('charleston')?.port).toBe('Charleston');
    const paired = pairRows(['aberdeen', 'charleston'], compareResponse);
    expect(paired.has('aberdeen')).toBe(false);
    expect(paired.get('charleston')?.port).toBe('Charleston');
  });
});

const BY_SLUG: Record<string, PortSummary> = { savannah, charleston, aberdeen };
const row = (p: PortSummary): CompareRow => ({
  ...p,
  forecast_7d_p50: null,
  forecast_direction: null,
  forecast_horizon_days: null,
  wait_hours_p50: null,
  probability_of_waiting: null,
});

function comparison(queries: string[]): CompareResponse {
  const rows = queries.flatMap((q) => (BY_SLUG[q] ? [row(BY_SLUG[q])] : []));
  const least = [...rows].sort((a, b) => (a.waiting ?? Infinity) - (b.waiting ?? Infinity))[0];
  return {
    as_of: '2025-03-18',
    ports: rows,
    least_waiting: least?.port ?? null,
    not_found: queries.filter((q) => !BY_SLUG[q]).map((query) => ({ query, candidates: [] })),
    freshness,
  };
}

/** The API for the Compare page; `hold()` makes the next comparisons wait until `release()`. */
function compareApi(more: Routes = {}) {
  let gate: Promise<void> | null = null;
  let open: () => void = () => {};
  const queues = Object.fromEntries(
    Object.values(BY_SLUG).map((p) => [`/ports/${p.slug}/queue`, { ...queueResponse, port: p.port, key: p.key }]),
  );
  mockApi({
    '/meta': meta,
    '/ports': portsResponse,
    ...queues,
    '/compare': async (url: URL) => {
      if (gate) await gate;
      return jsonResponse(comparison((url.searchParams.get('ports') ?? '').split(',')));
    },
    ...more,
  });
  return {
    hold: () => {
      gate = new Promise((resolve) => {
        open = resolve;
      });
    },
    release: () => {
      gate = null;
      open();
    },
  };
}

const figures = () => screen.getByRole('table', { name: /Figures for/ });
const columnHeads = (table: HTMLElement) => within(table).getAllByRole('columnheader').map((th) => th.textContent);
/** The names in the row of chosen ports, as their remove buttons say them. */
const chosen = () =>
  within(screen.getByRole('list', { name: 'Selected ports' }))
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label')?.replace('Remove ', ''));
/** Each cell begins with the name of its port, which a phone shows in place of the column heads. */
function cellsOf(table: HTMLElement, measure: RegExp) {
  const tr = within(table).getByRole('rowheader', { name: measure }).closest('tr') as HTMLElement;
  return within(tr).getAllByRole('cell').map((td) => td.textContent);
}
const open = (ports?: string) => renderPage(<ComparePage />, { path: '/compare', url: ports ? `/compare?ports=${ports}` : '/compare' });

describe('ComparePage', () => {
  it('starts with a few pairs, of ports that are in the list', async () => {
    const pair = { ...portsResponse, ports: [savannah, charleston] };
    compareApi({ '/ports': pair });
    open();
    expect(await screen.findByRole('heading', { name: 'Pick at least two ports' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Savannah and Charleston' })).toHaveAttribute('href', '/compare?ports=savannah,charleston');
    expect(screen.queryByRole('link', { name: 'Houston and New Orleans' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('draws the history of the chosen ports, and does not call its days sampled: since 2024 every day is processed', async () => {
    compareApi();
    open('savannah,charleston');
    const chart = await screen.findByRole('application');
    expect(chart).toHaveAccessibleName('Ships waiting at Savannah and Charleston, Dec 19, 2024 to Mar 18, 2025');
    const figure = screen.getByRole('figure', { name: 'Ships waiting, past 90 days' });
    expect(within(figure).getByText(/^Daily averages/)).toHaveTextContent('Each port keeps its colour and shape while it is on the page.');
    expect(figure).not.toHaveTextContent('sampled');
  });

  it('switches the chart to ships at berth', async () => {
    compareApi();
    const user = userEvent.setup();
    open('savannah,charleston');
    await screen.findByRole('application');
    await user.click(screen.getByRole('button', { name: 'At berth' }));
    expect(screen.getByRole('figure', { name: 'Ships at berth, past 90 days' })).toBeInTheDocument();
    expect(screen.getByRole('application')).toHaveAccessibleName(/^Ships at berth at Savannah and Charleston/);
  });

  it('puts the figures of each port in a column of its own, with the status the API sent', async () => {
    compareApi();
    open('savannah,charleston');
    await screen.findByRole('table', { name: 'Figures for Mar 18, 2025, one column for each port' });
    expect(cellsOf(figures(), /^Status/)).toEqual(['SavannahNormal', 'CharlestonHigh']);
    expect(cellsOf(figures(), /^Against normal/)).toEqual(['Savannah−14%', 'Charleston+54%']);
    expect(within(figures()).getByRole('link', { name: 'See Savannah' })).toHaveAttribute('href', '/ports/savannah');
  });

  it('names no winner: a port is only judged by its own past', async () => {
    compareApi();
    open('savannah,charleston');
    await screen.findByRole('table', { name: /Figures for/ });
    const words = screen.getByRole('region', { name: 'Each port is judged by its own past' });
    expect(words).toHaveTextContent('These two ports are not the same size. Savannah’s median over the past year is 11.8 ships waiting. Charleston’s is 3.4.');
    expect(words).toHaveTextContent('By that measure Savannah’s 9.8 is normal, and Charleston’s 5.5 is high.');
    expect(document.body).not.toHaveTextContent(/fewest|best|worst/i);
  });

  it('says that a status above Normal needs some ships, only beside a port quiet enough for it to matter', async () => {
    compareApi();
    const { unmount } = open('savannah,charleston');
    expect(await screen.findByRole('table', { name: /Figures for/ })).not.toHaveTextContent('also needs at least');
    unmount();
    open('savannah,aberdeen');
    expect(await screen.findByRole('table', { name: /Figures for/ })).toHaveTextContent('Elevated also needs at least 1 ship waiting, and High at least 2.');
  });

  it('writes the reason under the dash of a missing figure', async () => {
    compareApi();
    open('savannah,charleston');
    await screen.findByRole('table', { name: /Figures for/ });
    expect(cellsOf(figures(), /^Forecast for Mar 25/)).toEqual([
      'SavannahNot available.No forecast for this port',
      'CharlestonNot available.No forecast for this port',
    ]);
    expect(cellsOf(figures(), /^Chance of having to wait/)[0]).toBe('SavannahNot available.No estimate for this port');
    expect(cellsOf(figures(), /^Change/)[0]).toBe('SavannahNot available.Too few days with data to compare');
  });

  it('names the port that is left when one of two is removed, and keeps the focus in the row', async () => {
    compareApi();
    const user = userEvent.setup();
    open('savannah,charleston');
    await screen.findByRole('table', { name: /Figures for/ });

    await user.click(screen.getByRole('button', { name: 'Remove Savannah' }));
    expect(chosen()).toEqual(['Charleston']);
    expect(screen.getByRole('button', { name: 'Remove Charleston' })).toHaveFocus();
    expect(screen.queryByRole('table', { name: /Figures for/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add one more port to compare' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove Charleston' }));
    expect(screen.getByRole('combobox', { name: 'Add a port' })).toHaveFocus();
  });

  it('never shows a row under another port while the new selection loads', async () => {
    const api = compareApi();
    const user = userEvent.setup();
    open('savannah,charleston,aberdeen');
    await screen.findByRole('table', { name: /Figures for/ });
    expect(columnHeads(figures())).toEqual(['Measure', 'Savannah', 'Charleston', 'Aberdeen']);

    api.hold();
    await user.click(screen.getByRole('button', { name: 'Remove Savannah' }));
    // The previous rows stay on screen while charleston,aberdeen loads, each under its own port.
    expect(columnHeads(figures())).toEqual(['Measure', 'Charleston', 'Aberdeen']);
    expect(cellsOf(figures(), /^Ships waiting/)).toEqual(['Charleston5.5', 'Aberdeen1.8']);
    expect(chosen()).toEqual(['Charleston', 'Aberdeen']);
    expect(figures().closest('[aria-busy="true"]')).not.toBeNull();

    api.release();
    await waitFor(() => expect(figures().closest('[aria-busy="true"]')).toBeNull());
    expect(columnHeads(figures())).toEqual(['Measure', 'Charleston', 'Aberdeen']);
  });

  it('drops the warning for a name that is no longer selected', async () => {
    const api = compareApi({
      '/ports/atlantis/queue': () => jsonResponse({ detail: "no single port matches 'atlantis'", candidates: [] }, 404),
    });
    const user = userEvent.setup();
    open('savannah,atlantis');
    expect(await screen.findByRole('complementary', { name: 'No port matches “atlantis”' })).toBeInTheDocument();
    // The name has no history either, but that is no failure to try again.
    expect(screen.queryByText(/could not be loaded/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove atlantis' }));
    api.hold();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Add a port' }), 'charleston');
    expect(chosen()).toEqual(['Savannah', 'Charleston']);
    expect(screen.queryByRole('complementary', { name: 'No port matches “atlantis”' })).not.toBeInTheDocument();
    expect(columnHeads(figures())).toEqual(['Measure', 'Savannah']);

    api.release();
    await waitFor(() => expect(columnHeads(figures())).toEqual(['Measure', 'Savannah', 'Charleston']));
  });

  it('still draws the other ports when the history of one fails, and offers to try again', async () => {
    let fail = true;
    const user = userEvent.setup();
    compareApi({
      '/ports/charleston/queue': () => (fail ? jsonResponse({ detail: 'broken' }, 500) : jsonResponse({ ...queueResponse, port: 'Charleston', key: 'Charleston' })),
    });
    open('savannah,charleston');
    expect(await screen.findByText('The history of Charleston could not be loaded')).toBeInTheDocument();
    expect(screen.getByRole('application')).toHaveAccessibleName(/^Ships waiting at Savannah, /);

    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByRole('application')).toHaveAccessibleName(/^Ships waiting at Savannah and Charleston, /));
    expect(screen.queryByText(/could not be loaded/)).not.toBeInTheDocument();
  });

  it('shows its head and one panel when the API does not answer', async () => {
    const down = () => {
      throw new TypeError('Failed to fetch');
    };
    mockApi({ '/meta': down, '/ports': down, '/compare': down, '/ports/savannah/queue': down, '/ports/charleston/queue': down });
    open('savannah,charleston');
    expect(await screen.findByText('Cannot reach the DockWise API')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Compare ports' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Selected ports' })).not.toBeInTheDocument();
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
  });
});
