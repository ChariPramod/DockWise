import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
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
const ports = { ...portsResponse, count: 5, ports: [...portsResponse.ports, laLb] };

/** The LA-LB run of Sep 7-8, 2026 from the served snapshot: it peaked on Sep 8. */
const laRun: Anomaly = {
  port: 'Los Angeles-Long Beach',
  key: 'Los Angeles-Long Beach',
  date: '2026-09-07',
  end_date: '2026-09-08',
  peak_date: '2026-09-08',
  days: 2,
  kind: 'queue_above_95th_percentile',
  score: 2.0,
  observed: 19.6,
  expected: 18.5,
  explanation: 'ships waiting reached 19.6, above the 95th percentile of the previous 365 days (18.5), 2026-09-07 to 2026-09-08',
  event: null,
};

function run(port: PortSummary, date: string, days: number, explanation: string): Anomaly {
  const end = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)) + days - 1));
  const endDate = end.toISOString().slice(0, 10);
  return { ...laRun, port: port.port, key: port.key, date, end_date: endDate, peak_date: endDate, days, explanation };
}

const flags = (items: Anomaly[]): AnomaliesResponse => ({
  count: items.length,
  total: items.length,
  items,
  available: true,
  freshness,
});

/** The value a list item gives for one fact ("Peak day", ...). */
function fact(item: HTMLElement, label: string): string | null | undefined {
  return within(item).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;
}

describe('AlertsPage', () => {
  it('lists a period still under way on the chosen date, with its span and its peak', async () => {
    const fetchMock = mockApi({ '/meta': meta, '/ports': ports, '/anomalies': flags([laRun]) });
    renderPage(<AlertsPage />, { path: '/alerts', url: '/alerts?port=los-angeles-long-beach&since=2026-09-08' });

    const panel = await screen.findByRole('region', { name: 'Flagged periods at Los Angeles-Long Beach' });
    const item = await within(panel).findByRole('listitem');
    expect(panel).toHaveTextContent('1 flagged period (2 days in all) under way on or after Sep 8, 2026, newest first by start date.');
    expect(item.querySelector('.anomaly-head')).toHaveTextContent('Sep 7, 2026 to Sep 8, 2026 (2 days) · Queue above 95th percentile');
    // The observed value and the threshold are the peak day's, and say so.
    expect(fact(item, 'Peak day')).toBe('Sep 8, 2026');
    expect(fact(item, 'Ships waiting on the peak day')).toBe('19.6');
    expect(fact(item, 'Threshold (95th percentile of the previous 365 days)')).toBe('18.5');
    expect(item).not.toHaveTextContent('Expected');

    const url = new URL(String(fetchMock.mock.calls.find(([u]) => String(u).includes('/anomalies'))?.[0]));
    expect(url.searchParams.get('since')).toBe('2026-09-08');
    expect(url.searchParams.get('port')).toBe('los-angeles-long-beach');
  });

  it('says only that nothing is flagged when no period matches, never that the queue was usual', async () => {
    mockApi({ '/meta': meta, '/ports': ports, '/anomalies': flags([]) });
    renderPage(<AlertsPage />, { path: '/alerts', url: '/alerts?port=savannah&since=2026-09-08' });

    expect(await screen.findByText('No flagged periods match')).toBeInTheDocument();
    expect(screen.getByText(/^No flagged period at Savannah/)).toHaveTextContent(
      'No flagged period at Savannah was under way on or after Sep 8, 2026.',
    );
    expect(screen.queryByText(/usual range/)).not.toBeInTheDocument();
  });

  it('counts flagged periods and the days they cover, not periods as days', async () => {
    const items = [laRun, run(savannah, '2026-08-21', 1, 'one day at Savannah'), run(laLb, '2026-07-01', 3, 'three days at LA-LB')];
    mockApi({ '/meta': meta, '/ports': ports, '/anomalies': flags(items) });
    renderPage(<AlertsPage />, { path: '/alerts', url: '/alerts' });

    const panel = await screen.findByRole('region', { name: 'Flagged periods, all ports' });
    expect(await within(panel).findAllByRole('listitem')).toHaveLength(3);
    expect(panel).toHaveTextContent('3 flagged periods (6 days in all), newest first by start date.');
    expect(panel).not.toHaveTextContent('flagged days');
    // A one-day period gives its one date.
    const oneDay = within(panel).getByText('one day at Savannah').closest('li') as HTMLElement;
    expect(oneDay.querySelector('.anomaly-head')).toHaveTextContent(/^Aug 21, 2026 · Savannah · Queue above 95th percentile$/);
  });

  it('at the limit, points to a port for older periods, not to a date that only keeps newer ones', async () => {
    const items = Array.from({ length: 200 }, (_, i) => run(savannah, `2026-0${1 + Math.floor(i / 28)}-${String(1 + (i % 28)).padStart(2, '0')}`, 1, `day ${i}`));
    mockApi({ '/meta': meta, '/ports': ports, '/anomalies': flags(items) });
    renderPage(<AlertsPage />, { path: '/alerts', url: '/alerts?since=2026-01-01' });

    const panel = await screen.findByRole('region', { name: 'Flagged periods, all ports' });
    expect(await within(panel).findAllByRole('listitem')).toHaveLength(200);
    expect(panel).toHaveTextContent('Showing the newest 200; pick a port to see older ones.');
    expect(panel).not.toHaveTextContent('start date to see older');
  });

  it('says when the snapshot does not record a period’s peak day', async () => {
    mockApi({ '/meta': meta, '/ports': ports, '/anomalies': flags([{ ...laRun, peak_date: null }]) });
    renderPage(<AlertsPage />, { path: '/alerts', url: '/alerts?port=los-angeles-long-beach' });

    const item = await screen.findByRole('listitem');
    expect(fact(item, 'Peak day')).toContain('Not available: the peak day is not recorded for this period');
    expect(fact(item, 'Ships waiting on the peak day')).toBe('19.6');
  });

  it('shows a loading state, never the previous port’s flags, while another port loads', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockApi({
      '/meta': meta,
      '/ports': ports,
      '/anomalies': async (url: URL) => {
        if (url.searchParams.get('port') === 'savannah') {
          await held;
          return jsonResponse(flags([run(savannah, '2026-08-21', 1, 'flagged at Savannah')]));
        }
        return jsonResponse(flags([run(charleston, '2026-07-01', 3, 'flagged at Charleston')]));
      },
    });
    const user = userEvent.setup();
    renderPage(<AlertsPage />, { path: '/alerts', url: '/alerts?port=charleston' });
    expect(await screen.findByText('flagged at Charleston')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Port'), 'savannah');
    const panel = screen.getByRole('region', { name: 'Flagged periods at Savannah' });
    expect(within(panel).getByRole('status')).toHaveTextContent('Loading flagged periods');
    expect(screen.queryByText('flagged at Charleston')).not.toBeInTheDocument();

    release();
    expect(await within(panel).findByText('flagged at Savannah')).toBeInTheDocument();
  });
});
