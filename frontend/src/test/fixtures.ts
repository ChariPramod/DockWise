/**
 * Payloads for tests, copied from a running DockWise API (snapshot with data date
 * 2025-03-18) and trimmed. Keep them in the API's exact shape.
 */

import type {
  AdvisorAnswer,
  CompareResponse,
  Freshness,
  MetaResponse,
  PortSummary,
  PortsResponse,
  QueueResponse,
} from '../api/types';

export const freshness: Freshness = {
  data_through: '2025-03-18',
  days_old: 636,
  live: false,
  note: 'Based on the NOAA AIS archive, which is published quarterly; the latest day available here is 2025-03-18 (636 days ago). It describes that date, not today.',
};

export const meta: MetaResponse = {
  as_of: '2025-03-18',
  built_at: '2026-12-14T22:10:41+00:00',
  first_day: '2021-07-27',
  days_built: 74,
  ports_monitored: 79,
  tables: {
    ports: { rows: 118, available: true },
    queue: { rows: 8732, available: true },
    forecasts: { rows: 0, available: false },
    wait_grid: { rows: 0, available: false },
    anomalies: { rows: 0, available: false },
    vessels: { rows: 975, available: true },
    validation: { rows: 134, available: true },
  },
  models: {},
  sources: {
    positions: 'NOAA Office for Coastal Management, MarineCadastre nationwide AIS (published quarterly)',
    port_registry: 'IMF PortWatch ports database',
  },
  live_feed: false,
  freshness,
};

export const savannah: PortSummary = {
  port: 'Savannah',
  key: 'Savannah',
  slug: 'savannah',
  locode: 'USSAV',
  region: 'East Coast',
  lat: 32.104,
  lon: -81.1005,
  monitored: true,
  date: '2025-03-18',
  waiting: 9.8,
  at_berth: 8.8,
  status: 'normal',
  waiting_7d_avg: 9.8,
  change_vs_prior_7d: null,
  recent_window_days: 7,
  vs_normal_pct: -14.0,
  normal: { waiting_median: 11.8, waiting_p75: 14.1, waiting_p90: 19.5, waiting_mean: 11.3, at_berth_mean: 9.5, window_days: 365 },
  quirk: null,
};

export const charleston: PortSummary = {
  port: 'Charleston',
  key: 'Charleston',
  slug: 'charleston',
  locode: 'USCHS',
  region: 'East Coast',
  lat: 32.8993,
  lon: -79.9212,
  monitored: true,
  date: '2025-03-18',
  waiting: 5.5,
  at_berth: 11.7,
  status: 'high',
  waiting_7d_avg: 5.5,
  change_vs_prior_7d: null,
  recent_window_days: 7,
  vs_normal_pct: 54.0,
  normal: { waiting_median: 3.4, waiting_p75: 5.3, waiting_p90: 5.5, waiting_mean: 3.6, at_berth_mean: 9.2, window_days: 365 },
  quirk: null,
};

export const aberdeen: PortSummary = {
  port: 'Aberdeen',
  key: 'Aberdeen',
  slug: 'aberdeen',
  locode: 'USAEK',
  region: 'West Coast',
  lat: 46.966,
  lon: -123.8478,
  monitored: true,
  date: '2025-03-18',
  waiting: 1.8,
  at_berth: 0.4,
  status: 'elevated',
  waiting_7d_avg: 1.8,
  change_vs_prior_7d: null,
  recent_window_days: 7,
  vs_normal_pct: 221.0,
  normal: { waiting_median: 0.2, waiting_p75: 1.1, waiting_p90: 1.3, waiting_mean: 0.6, at_berth_mean: 0.6, window_days: 365 },
  quirk: null,
};

/** Not in the live snapshot as such: a port whose figures are missing on the data date. */
export const albany: PortSummary = {
  port: 'Albany',
  key: 'Albany',
  slug: 'albany',
  locode: 'USALB',
  region: 'East Coast',
  lat: 42.6418,
  lon: -73.7533,
  monitored: true,
  date: '2025-03-18',
  waiting: null,
  at_berth: null,
  status: null,
  waiting_7d_avg: null,
  change_vs_prior_7d: null,
  recent_window_days: 7,
  vs_normal_pct: null,
  normal: { waiting_median: 0.0, waiting_p75: 0.1, waiting_p90: 0.3, waiting_mean: 0.1, at_berth_mean: 0.5, window_days: 365 },
  quirk: 'figures for this port are sparse',
};

export const portsResponse: PortsResponse = {
  as_of: '2025-03-18',
  count: 4,
  ports: [aberdeen, albany, charleston, savannah],
  freshness,
};

export const queueResponse: QueueResponse = {
  port: 'Savannah',
  key: 'Savannah',
  start: '2024-12-19',
  end: '2025-03-18',
  stats: { days: 3, waiting_avg: 11.6, waiting_peak: 25.5, waiting_peak_date: '2025-02-04', at_berth_avg: 9.7, days_with_queue: 3 },
  series: [
    { date: '2025-02-04', waiting: 25.5, waiting_max: 29, waiting_cargo: 25.5, waiting_tanker: 0, at_berth: 4.2, berth_arrivals: null, wait_hours_mean: null },
    { date: '2025-02-18', waiting: 20.6, waiting_max: 23, waiting_cargo: 19.3, waiting_tanker: 1.3, at_berth: 11.3, berth_arrivals: null, wait_hours_mean: null },
    { date: '2025-03-18', waiting: 9.8, waiting_max: 12, waiting_cargo: 9.8, waiting_tanker: 0, at_berth: 8.8, berth_arrivals: null, wait_hours_mean: null },
  ],
  freshness,
};

export const compareResponse: CompareResponse = {
  as_of: '2025-03-18',
  ports: [savannah, charleston].map((p) => ({
    ...p,
    forecast_7d_p50: null,
    forecast_direction: null,
    forecast_horizon_days: null,
    wait_hours_p50: null,
    probability_of_waiting: null,
  })),
  least_waiting: 'Charleston',
  not_found: [],
  freshness,
};

export const advisorAnswer: AdvisorAnswer = {
  answer: 'Savannah had 9.8 ships waiting on 2025-03-18 (status: normal).',
  intent: 'port_status',
  intent_confidence: 0.92,
  ports: ['Savannah'],
  provider: 'offline',
  tool_calls: [{ name: 'port_status', args: { port: 'Savannah' }, ok: true }],
  grounding: { numbers_checked: 1, ungrounded: [], grounded: true },
  fallback_used: false,
  fallback_reason: null,
  as_of: '2025-03-18',
  session_id: 'test-session',
  usage: {},
};
