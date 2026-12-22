import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePorts } from '../api/queries';
import { formatClock } from '../lib/display';
import { NO_NORMAL, plainReason } from '../lib/reasons';
import { meta, portsResponse } from '../test/fixtures';
import { jsonResponse, mockApi } from '../test/http';
import { renderPage } from '../test/render';
import { Outage, useOutage } from './Outage';
import { RefreshBar } from './RefreshBar';
import { NoFigure, Term } from './Term';

const down = () => jsonResponse({ detail: 'no serving snapshot' }, 503);

function Page() {
  const ports = usePorts();
  const outage = useOutage(ports);
  if (outage) return <Outage outage={outage} />;
  return (
    <>
      <RefreshBar />
      <p>{ports.data ? `${ports.data.count} ports` : 'Loading the ports'}</p>
    </>
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('no figures at all', () => {
  it('shows one panel, keeps it while it tries again, and then the page', async () => {
    mockApi({ '/meta': down, '/ports': down });
    renderPage(<Page />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No data snapshot is published');
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
    expect(screen.getByText('uv run dockwise serve publish')).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'For developers' }));
    expect(screen.getByRole('button', { name: 'For developers' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('uv run dockwise serve publish')).toBeVisible();

    let answer: () => void = () => {};
    const ready = new Promise<void>((resolve) => (answer = resolve));
    const slow = (body: unknown) => () => ready.then(() => jsonResponse(body));
    mockApi({ '/meta': slow(meta), '/ports': slow(portsResponse) });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Trying again' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('No data snapshot is published');
    answer();
    expect(await screen.findByText(`${portsResponse.count} ports`)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('is not shown when only one of the two requests failed', async () => {
    mockApi({ '/meta': down, '/ports': portsResponse });
    renderPage(<Page />);
    expect(await screen.findByText(`${portsResponse.count} ports`)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('is not shown when the API answered that there is no such port', async () => {
    mockApi({ '/meta': down, '/ports': () => jsonResponse({ detail: 'no such port', candidates: [] }, 404) });
    const { client } = renderPage(<Page />);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('a failed refresh', () => {
  beforeEach(() => void mockApi({ '/meta': meta, '/ports': portsResponse }));

  it('keeps the figures, says once when they were loaded, and goes away when they load again', async () => {
    const { client } = renderPage(<Page />);
    await screen.findByText(`${portsResponse.count} ports`);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    mockApi({ '/meta': down, '/ports': down });
    await client.refetchQueries();
    const bar = await screen.findByRole('status');
    expect(bar).toHaveTextContent(/^Could not refresh\. The figures below were loaded at \d+:\d\d [ap]m and may be out of date\./);
    expect(screen.getByText(`${portsResponse.count} ports`)).toBeInTheDocument();
    mockApi({ '/meta': meta, '/ports': portsResponse });
    fireEvent.click(within(bar).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });

  it('writes the day too after 24 hours', () => {
    const at = new Date(2026, 11, 21, 14, 40).getTime();
    expect(formatClock(at, at + 60_000)).toBe('at 2:40 pm');
    expect(formatClock(at, at + 25 * 3_600_000)).toBe('on Dec 21 at 2:40 pm');
  });
});

describe('a word that opens', () => {
  it('opens one note at a time, on a press, and gives the focus back', () => {
    renderPage(
      <p>
        Ships <Term title="At berth" text="Stationary within 500 meters of a dock." to="/methods#waiting">at berth</Term>, against normal{' '}
        <NoFigure {...NO_NORMAL} />
      </p>,
    );
    const word = screen.getByRole('button', { name: 'at berth' });
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    fireEvent.click(word);
    expect(word).toHaveAttribute('aria-expanded', 'true');
    expect(word).toHaveAccessibleDescription('Stationary within 500 meters of a dock.');
    expect(within(screen.getByRole('note')).getByRole('link', { name: 'More in Methods' })).toHaveAttribute('href', '/methods#waiting');

    fireEvent.click(screen.getByRole('button', { name: 'Not available. Why?' }));
    expect(screen.getAllByRole('note')).toHaveLength(1);
    expect(screen.getByRole('note')).toHaveTextContent('No figureCloseThe normal level of this port is under 0.5 ships.');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not available. Why?' })).toHaveFocus();

    fireEvent.click(word);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(word).toHaveFocus();
    expect(word).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('reasons', () => {
  it('puts the known one in plain words and keeps the others', () => {
    const known = 'the models cover the ports that were busy enough over the year their ports were chosen on, and this is not one of them';
    expect(plainReason(known)).toMatch(/^The forecast covers only ports with enough waiting ships/);
    expect(plainReason(known, 'estimate')).toMatch(/^The estimate covers/);
    expect(plainReason('no forecast is published for this port')).toBe('No forecast is published for this port.');
    expect(plainReason(null)).toBe('');
  });
});
