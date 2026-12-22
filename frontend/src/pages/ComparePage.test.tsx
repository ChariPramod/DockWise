import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { CompareResponse, CompareRow, PortSummary } from '../api/types';
import { aberdeen, charleston, compareResponse, freshness, meta, portsResponse, queueResponse, savannah } from '../test/fixtures';
import { jsonResponse, mockApi } from '../test/http';
import { renderPage } from '../test/render';
import ComparePage, { MAX_PORTS, pairRows, parseSelection } from './ComparePage';

// jsdom cannot measure; give charts a fixed size.
vi.mock('recharts', async (importOriginal) => {
  const mod = await importOriginal<typeof import('recharts')>();
  return {
    ...mod,
    ResponsiveContainer: ({ children }: { children: ReactNode }) =>
      isValidElement(children) ? cloneElement(children as ReactElement<{ width?: number; height?: number }>, { width: 800, height: 300 }) : null,
  };
});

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
function compareApi() {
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
const chips = () => within(screen.getByRole('list', { name: /Selected ports/ })).getAllByRole('listitem').map((li) => li.textContent);
function cellsOf(table: HTMLElement, measure: string) {
  const tr = within(table).getByRole('rowheader', { name: measure }).closest('tr') as HTMLElement;
  return within(tr).getAllByRole('cell').map((td) => td.textContent);
}

describe('ComparePage', () => {
  it('does not call the days of the chart sampled: since 2024 every day is processed', async () => {
    compareApi();
    renderPage(<ComparePage />, { path: '/compare', url: '/compare?ports=savannah,charleston' });

    const caption = await screen.findByText(/Each port has its own colour and marker shape/);
    expect(caption).toHaveTextContent('Gaps between days with data longer than a few weeks are left blank.');
    expect(caption).not.toHaveTextContent('sampled');
  });

  it('names the port that is left when one of two is removed', async () => {
    compareApi();
    const user = userEvent.setup();
    renderPage(<ComparePage />, { path: '/compare', url: '/compare?ports=savannah,charleston' });
    await screen.findByRole('table', { name: /Figures for/ });

    await user.click(screen.getByRole('button', { name: 'Remove Savannah' }));
    expect(chips()).toEqual(['Charleston×']);
    expect(screen.getByRole('button', { name: 'Remove Charleston' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /Figures for/ })).not.toBeInTheDocument();
    expect(screen.getByText('Add one more port to compare')).toBeInTheDocument();
  });

  it('never shows a row under another port while the new selection loads', async () => {
    const api = compareApi();
    const user = userEvent.setup();
    renderPage(<ComparePage />, { path: '/compare', url: '/compare?ports=savannah,charleston,aberdeen' });
    await screen.findByRole('table', { name: /Figures for/ });
    expect(columnHeads(figures())).toEqual(['Measure', 'Savannah', 'Charleston', 'Aberdeen']);
    expect(screen.getByText(/Fewest ships waiting on/)).toHaveTextContent('Aberdeen');

    api.hold();
    await user.click(screen.getByRole('button', { name: 'Remove Savannah' }));
    // The previous rows stay on screen while charleston,aberdeen loads, each under its own port.
    expect(columnHeads(figures())).toEqual(['Measure', 'Charleston', 'Aberdeen']);
    expect(cellsOf(figures(), 'Ships waiting')).toEqual(['5.5', '1.8']);
    expect(chips()).toEqual(['Charleston×', 'Aberdeen×']);
    expect(screen.queryByText(/Fewest ships waiting on/)).not.toBeInTheDocument();

    api.release();
    await waitFor(() => expect(screen.getByText(/Fewest ships waiting on/)).toHaveTextContent('Aberdeen'));
    expect(columnHeads(figures())).toEqual(['Measure', 'Charleston', 'Aberdeen']);
  });

  it('drops the warning for a name that is no longer selected', async () => {
    const api = compareApi();
    const user = userEvent.setup();
    renderPage(<ComparePage />, { path: '/compare', url: '/compare?ports=savannah,atlantis' });
    expect(await screen.findByRole('complementary', { name: 'No port matches “atlantis”' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove atlantis' }));
    api.hold();
    await user.selectOptions(screen.getByLabelText('Add a port'), 'charleston');
    expect(chips()).toEqual(['Savannah×', 'Charleston×']);
    expect(screen.queryByRole('complementary', { name: 'No port matches “atlantis”' })).not.toBeInTheDocument();
    expect(columnHeads(figures())).toEqual(['Measure', 'Savannah']);

    api.release();
    await waitFor(() => expect(columnHeads(figures())).toEqual(['Measure', 'Savannah', 'Charleston']));
  });
});
