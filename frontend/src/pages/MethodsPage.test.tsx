import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MetaResponse, ModelCard, ValidationPoint, ValidationResponse, Vessel, VesselsResponse } from '../api/types';
import { freshness, meta as baseMeta } from '../test/fixtures';
import { jsonResponse, mockApi } from '../test/http';
import { renderPage } from '../test/render';
import MethodsPage from './MethodsPage';

const meta: MetaResponse = {
  ...baseMeta,
  as_of: '2025-03-18',
  built_at: '2025-04-20T07:05:09+00:00',
  first_day: '2021-07-27',
  days_built: 1024,
  ports_monitored: 71,
  models: { ...baseMeta.models, labels: 'rules_v3.2' },
  sources: { positions: 'The AIS archive', port_registry: 'The port list', geofences: 'The charts', validation: 'The official series' },
  live_feed: false,
};

const point = (port: string, date: string, segment: string, official: number, ours: number): ValidationPoint => ({
  date,
  port,
  segment,
  bts_awaiting_berth: official,
  waiting_cargo_mean: ours,
  waiting_large_cargo_mean: ours,
  waiting_container_mean: ours,
});
const LA_LB = 'Los Angeles-Long Beach';

const row = (segment: string, figures: Partial<Record<string, number>> = {}, measure = 'waiting_container_mean') => ({
  segment,
  measure,
  days: 90,
  official_mean: 5.2,
  ais_mean: 5.6,
  bias: 0.4,
  mean_abs_diff: 0.8,
  within_2: 0.93,
  pearson: 0.945,
  ...figures,
});

const validation: ValidationResponse = {
  available: true,
  series: [
    point('Savannah', '2021-07-27', 'Savannah', 12, 11.5),
    point('Savannah', '2024-01-02', 'Savannah, held-out period', 6, 5.9),
    point('Savannah', '2025-03-11', 'Savannah, held-out period', 4, 4.1),
    point(LA_LB, '2021-07-27', `${LA_LB}, queue near shore`, 26, 18),
    point(LA_LB, '2023-03-28', `${LA_LB}, queue held offshore`, 3, 1),
    point(LA_LB, '2025-03-11', `${LA_LB}, held-out period`, 1, 1.2),
  ],
  agreement: [
    row('Savannah awaiting berth, held-out period', { ais_mean: 99 }, 'waiting_cargo_mean'),
    row('Savannah awaiting berth, held-out period'),
    row('LA-LB awaiting berth, held-out period', { within_2: 1 }),
    row('All U.S. ports awaiting berth, held-out period'),
    row('All U.S. ports awaiting berth'),
    row('LA-LB awaiting berth, queue near shore', { bias: -10.2, mean_abs_diff: 10.4 }),
    row('LA-LB awaiting berth, queue held offshore', { days: 33, official_mean: 31.4, ais_mean: 7.1 }),
    row('Gulf Coast anchored'),
  ],
  freshness,
};

/** Fourteen days: a clear gain, except on the days in `level`. */
const horizons = (level: number[]) =>
  Array.from({ length: 14 }, (_, i) => ({
    horizon: i + 1,
    skill: level.includes(i + 1) ? 0.001 : 0.013 + i * 0.001,
    skill_lo: level.includes(i + 1) ? -0.004 : 0.005,
    skill_hi: 0.03,
    coverage_served: 0.79,
  }));

const cards: Record<string, ModelCard> = {
  labels: {
    version: 'rules_v3.2',
    thresholds: { still_kn: 0.6, loiter_kn: 3, loiter_nm_per_hour: 1.25, berth_dock_m: 450, min_length_m: 100, max_wait_days: 30 },
    summary: 'Counts against the official series.',
  },
  queue_forecast: { version: 'gbm_quantile_cqr_v1', served_out_of_sample: { by_horizon: horizons([1, 12]) }, summary: 'The summary of the forecast card.', caveats: ['A caveat of the forecast card.'] },
  wait_time: {
    version: 'hurdle_gbm_v1',
    calls: { test: 65432 },
    scores: { model: { brier: 0.1614, share_below_p90: 0.903 }, history: { brier: 0.1803 } },
  },
  remaining_wait: { version: 'hazard_gbm_v2', scores: { improvement_ci95: [0.021, 0.034] }, data: { ports: 70 } },
  anomaly: {
    version: 'robust_z_cusum_v1.1',
    by_event: [{}, {}, {}],
    gate: { served: 'baseline', event_ports: 100, detected_by_baseline: 45, detected_by_detectors: 30 },
  },
};

const ship = (mmsi: number, state: Vessel['state']): Vessel => ({ mmsi, name: 'KIPPER', class: 'cargo', length_m: 200, state, port: 'Houston', lat: 29.2, lon: -94.6 });
const ships: VesselsResponse = {
  available: true,
  count: 3,
  port: 'Houston',
  as_of_hour: '2025-03-18 23:00:00',
  items: [ship(1, 'waiting'), ship(2, 'waiting'), ship(3, 'berth')],
  freshness,
};
const SHIPS = '/ports/houston/vessels';

type Answers = Partial<Record<'/meta' | '/models' | '/validation' | typeof SHIPS, unknown>>;
const answer = (over: Answers = {}) => mockApi({ '/meta': meta, '/models': cards, '/validation': validation, [SHIPS]: ships, ...over });
const show = (url = '/methods') => renderPage(<MethodsPage />, { path: '/methods', url });
const section = (name: string) => screen.findByRole('region', { name });
const down = () => jsonResponse({ detail: 'broken' }, 500);
const never = () => new Promise<Response>(() => {});

/** No styles and no layout in jsdom: say where each title stands. */
function placeTitles(tops: Record<string, number>) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return { top: tops[this.textContent ?? ''] ?? 0 } as DOMRect;
  });
}

const narrow = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Methods page', () => {
  it('names itself Methods and gives each section a title and an address', async () => {
    answer();
    show();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Methods$/);
    expect(document.title).toMatch(/^Methods/);
    const titles = ['This snapshot', 'When a ship is waiting', 'Validation', 'Models and their limits', 'Sources', 'Known limitations'];
    expect(screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent)).toEqual(titles);
    const links = within(screen.getByRole('navigation', { name: 'On this page' })).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(titles);
    for (const link of links) {
      const id = link.getAttribute('href')?.split('#')[1] ?? '';
      expect(document.getElementById(id)).toHaveAccessibleName(link.textContent ?? '');
    }
  });

  it('takes the snapshot from the API and gives the time in UTC', async () => {
    answer();
    show();
    const snapshot = await section('This snapshot');
    await waitFor(() => expect(snapshot).toHaveTextContent('71'));
    expect(snapshot).toHaveTextContent('1,024');
    expect(snapshot).toHaveTextContent('Mar 18, 2025');
    expect(snapshot).toHaveTextContent('Every day from January 1, 2024 on, and selected days from July 27, 2021');
    expect(snapshot).toHaveTextContent('April 20, 2025, 07:05 UTC');
    expect(snapshot).toHaveTextContent('Archive only. NOAA publishes it once a quarter.');
    expect(snapshot).toHaveTextContent('rules_v3.2');
    expect(await section('Sources')).toHaveTextContent('Official countsThe official series');
  });

  it('says how old the data was when the snapshot was built, not how old it is', async () => {
    answer();
    show();
    await waitFor(async () => expect(await section('Known limitations')).toHaveTextContent('The data ends 33 days before this snapshot was built.'));
  });

  it('describes the counting rules with the limits of the snapshot', async () => {
    answer();
    show();
    const waiting = await section('When a ship is waiting');
    const tests = within(waiting).getAllByRole('list')[0] as HTMLElement;
    expect(within(tests).getAllByRole('listitem')).toHaveLength(4);
    await waitFor(() => expect(waiting).toHaveTextContent('is 0.6 knots or less'));
    expect(waiting).toHaveTextContent('within 450 m of a listed dock');
    for (const word of ['Normal', 'Elevated', 'High']) expect(within(waiting).getByRole('heading', { level: 3, name: word })).toBeInTheDocument();
  });

  it('shows the rules at work on the ships at Houston, without a name or a number of a ship', async () => {
    answer();
    show();
    const waiting = await section('When a ship is waiting');
    expect(await within(waiting).findByRole('group', { name: 'Map of the waters off Houston with 2 ships waiting and 1 at berth' })).toBeInTheDocument();
    const key = within(waiting).getByRole('list', { name: 'Map key' });
    expect(within(key).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '2 waiting',
      '1 at berth',
      'Charted anchorage',
      'Mar 18, 2025, 23:00 UTC',
    ]);
    expect(waiting).toHaveTextContent('This count is for one hour, so it differs from the daily average.');
    expect(waiting).not.toHaveTextContent('KIPPER');
    expect(within(waiting).queryByRole('button', { name: /Zoom/ })).not.toBeInTheDocument();
  });

  it('has the rules without a map where the snapshot has no list of ships', async () => {
    answer({ [SHIPS]: { ...ships, available: false, reason: 'the ship positions are not part of this snapshot', as_of_hour: null, count: 0, items: [] } });
    show();
    const waiting = await section('When a ship is waiting');
    await waitFor(() => expect(waiting).not.toHaveTextContent('Loading'));
    expect(waiting).toHaveTextContent('It is standing still.');
    expect(within(waiting).queryByRole('group')).not.toBeInTheDocument();
    expect(within(waiting).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the like-for-like comparison and no other way of counting', async () => {
    answer();
    show();
    const table = await screen.findByRole('table', { name: 'All comparisons' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getByRole('rowheader').textContent)).toEqual([
      'Savannah',
      'LA-LB',
      'National',
      'National, 2021 to 2023',
      'LA-LB, near shore',
      'LA-LB, offshore',
    ]);
    const cells = within(rows[0] as HTMLElement).getAllByRole('cell');
    expect(cells.map((cell) => cell.lastElementChild?.textContent)).toEqual(['90', '5.2', '5.6', '0.8', '93%', '0.94']);

    const validationSection = await section('Validation');
    expect(within(validationSection).getAllByRole('figure')).toHaveLength(2);
    expect(validationSection).toHaveTextContent('90 dates that we did not use to set our counting rules. The official mean is 5.2 ships and ours is 5.6. The two are within 2 ships on 93% of the dates.');
    expect(validationSection).toHaveTextContent('On 33 dates in that period the official mean is 31.4 ships and ours is 7.1. Before that, with the queue near shore, we were still 10.2 ships short on average.');
    expect(validationSection).toHaveTextContent('The first three rows cover dates from January 2, 2024 to March 11, 2025, which were not used');
    expect(validationSection).toHaveTextContent('The last three cover July 27, 2021 to March 28, 2023.');
  });

  it('leaves out what the snapshot has no figures for', async () => {
    answer({ '/validation': { ...validation, agreement: [row('Savannah awaiting berth, held-out period', { pearson: undefined })] } });
    show();
    const table = await screen.findByRole('table', { name: 'All comparisons' });
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByRole('button', { name: /No figure|Not available/ })).toBeInTheDocument();
    expect(screen.queryByText('Where our count falls short')).not.toBeInTheDocument();
    expect(await section('Validation')).toHaveTextContent('The first row covers dates from');
  });

  it('fills the sentences about the models from their cards', async () => {
    answer();
    show();
    const table = await screen.findByRole('table', { name: /^Models/ });
    const did = (name: RegExp) => within(table).getByRole('row', { name });
    expect(did(/^Queue forecast/)).toHaveTextContent(
      'The error is 1.4 to 2.6% below the best simple rule on days 2 to 14, except day 12. On days 1 and 12 it is level. The 80% interval held 79% of actual values at 7 days.',
    );
    expect(did(/^Wait for an arriving ship/)).toHaveTextContent('On 65,432 test calls the Brier score is 0.161, against 0.180');
    expect(did(/^Remaining wait/)).toHaveTextContent('The 95% interval of the gain is 2.1 to 3.4%.');
    expect(did(/^Remaining wait/)).toHaveTextContent('It covers 70 ports');
    expect(did(/^Unusual days/)).toHaveTextContent('On 3 known disruptions it caught 45 of 100 event and port pairs, or 45%. The detectors we built caught 30, or 30%');
    // The API has no card for the advisor, so the page claims nothing about it.
    expect(within(table).queryByText('Advisor')).not.toBeInTheDocument();
  });

  it.each([
    ['another version', { ...cards.queue_forecast, version: 'gbm_quantile_cqr_v2' }],
    ['a missing figure', { ...cards.queue_forecast, served_out_of_sample: {} }],
    ['a day on which the simple rule was better', { ...cards.queue_forecast, served_out_of_sample: { by_horizon: [{ horizon: 7, skill: -0.02, skill_lo: -0.03, skill_hi: -0.01, coverage_served: 0.8 }] } }],
  ])('shows the words of the card itself for %s', async (_, card) => {
    answer({ '/models': { ...cards, queue_forecast: card } });
    show();
    const table = await screen.findByRole('table', { name: /^Models/ });
    const forecast = within(table).getByRole('row', { name: /^Queue forecast/ });
    expect(forecast).toHaveTextContent('The summary of the forecast card.');
    expect(forecast).toHaveTextContent('A caveat of the forecast card.');
    expect(forecast).not.toHaveTextContent('below the best simple rule');
  });

  it('keeps the full model cards behind a closed row', async () => {
    answer();
    show();
    const summary = await screen.findByText('Show the full model cards');
    const cardsRow = summary.closest('details') as HTMLDetailsElement;
    expect(cardsRow.open).toBe(false);
    await userEvent.click(summary);
    expect(cardsRow.open).toBe(true);
    expect(within(cardsRow).getByText(/^Counting rules/)).toBeInTheDocument();
    expect(within(cardsRow).getByText('Counts against the official series.')).toBeInTheDocument();
  });

  it('says so when the snapshot has no comparison and no model results', async () => {
    answer({ '/models': {}, '/validation': { ...validation, available: false, series: [], agreement: [] } });
    show();
    expect(await screen.findByText('No model results in this snapshot')).toBeInTheDocument();
    expect(await screen.findByText('No comparison in this snapshot')).toBeInTheDocument();
    // The typed limits stand in for those of the card.
    expect(await section('When a ship is waiting')).toHaveTextContent('is 0.5 knots or less');
  });

  it('lets each section wait and fail alone', async () => {
    let broken = true;
    answer({ '/models': never, '/validation': () => (broken ? down() : jsonResponse(validation)) });
    show();
    const validationSection = await section('Validation');
    expect(await within(validationSection).findByRole('alert')).toHaveTextContent('The validation could not be loaded');
    expect(await section('Models and their limits')).toHaveTextContent('Loading the model results…');
    await waitFor(async () => expect(await section('This snapshot')).toHaveTextContent('71'));
    broken = false;
    await userEvent.click(within(validationSection).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'All comparisons' })).toBeInTheDocument();
  });

  it('shows one panel and no section when the API gives nothing', async () => {
    answer({ '/meta': down, '/models': down, '/validation': down });
    show();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Methods' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Validation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'On this page' })).not.toBeInTheDocument();
  });

  it('marks the last section whose title has passed the top quarter of the window', async () => {
    answer();
    placeTitles({ 'This snapshot': -900, 'When a ship is waiting': -300, Validation: 100, 'Models and their limits': 600, Sources: 1500, 'Known limitations': 2000 });
    show();
    const nav = screen.getByRole('navigation', { name: 'On this page' });
    await waitFor(() => expect(within(nav).getByRole('link', { current: true })).toHaveTextContent('Validation'));
    placeTitles({ 'This snapshot': 100, 'When a ship is waiting': 400, Validation: 900, 'Models and their limits': 1600, Sources: 1900, 'Known limitations': 2300 });
    act(() => void window.dispatchEvent(new Event('scroll')));
    await waitFor(() => expect(within(nav).getByRole('link', { current: true })).toHaveTextContent('This snapshot'));
  });

  it('marks a short section at the end of the page when it was asked for', async () => {
    answer();
    vi.stubGlobal('scrollY', 3000);
    placeTitles({ 'This snapshot': -3000, 'When a ship is waiting': -2500, Validation: -2000, 'Models and their limits': -300, Sources: 250, 'Known limitations': 500 });
    show('/methods#sources');
    const nav = screen.getByRole('navigation', { name: 'On this page' });
    await waitFor(() => expect(within(nav).getByRole('link', { current: true })).toHaveTextContent('Sources'));
    await userEvent.click(within(nav).getByRole('link', { name: 'Known limitations' }));
    await waitFor(() => expect(within(nav).getByRole('link', { current: true })).toHaveTextContent('Known limitations'));
  });

  it('opens the sections from one row on a phone, and closes with Escape and after a choice', async () => {
    narrow();
    answer();
    const { router } = show();
    const nav = screen.getByRole('navigation', { name: 'On this page' });
    const row = within(nav).getByRole('button', { name: /^On this page/ });
    expect(within(nav).queryByRole('link')).not.toBeInTheDocument();
    await userEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(within(nav).getAllByRole('link')).toHaveLength(6);
    await userEvent.tab();
    await userEvent.keyboard('{Escape}');
    expect(row).toHaveFocus();
    expect(within(nav).queryByRole('link')).not.toBeInTheDocument();
    await userEvent.click(row);
    await userEvent.click(within(nav).getByRole('link', { name: 'Validation' }));
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(router.state.location.hash).toBe('#validation');
  });
});
