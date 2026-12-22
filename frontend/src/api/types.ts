/**
 * Response shapes of the DockWise v3 API (/api/v3).
 *
 * They mirror the dicts built in src/dockwise/serving/service.py and the AdvisorAnswer
 * dataclass in src/dockwise/advisor/agent.py. Any figure can be null: the service turns
 * NaN and missing values into null, and the UI must show those as "not available",
 * never as zero. Dates are ISO calendar dates (YYYY-MM-DD) and describe a past data
 * date from the archive, not today.
 */

export type StatusLevel = 'normal' | 'elevated' | 'high';

export interface Freshness {
  /** The data date: the last day the snapshot covers. */
  data_through: string;
  days_old: number;
  live: boolean;
  note: string;
}

export interface HealthResponse {
  status: 'ok' | 'no_snapshot' | string;
  as_of?: string;
  built_at?: string;
}

export interface MetaResponse {
  as_of: string;
  built_at: string;
  first_day: string;
  days_built: number;
  ports_monitored: number;
  tables: Record<string, { rows: number; available: boolean }>;
  models: Record<string, string | null>;
  sources: Record<string, string>;
  live_feed: boolean;
  freshness: Freshness;
}

export interface NormalLevels {
  waiting_median: number | null;
  waiting_p75: number | null;
  waiting_p90: number | null;
  waiting_mean: number | null;
  at_berth_mean: number | null;
  window_days: number;
}

export interface PortSummary {
  /** Display name, e.g. "Los Angeles-Long Beach". */
  port: string;
  /** Registry key; the advisor and anomaly rows use it. */
  key: string;
  slug: string;
  locode: string | null;
  region: string;
  lat: number | null;
  lon: number | null;
  monitored: boolean;
  /** Data date of the figures below. */
  date: string;
  waiting: number | null;
  at_berth: number | null;
  /** null for a port that is not monitored, or that has no figure on the data date. */
  status: StatusLevel | null;
  waiting_7d_avg: number | null;
  change_vs_prior_7d: number | null;
  /** Length of the "recent" window behind waiting_7d_avg and the change, in days. */
  recent_window_days?: number;
  vs_normal_pct: number | null;
  normal: NormalLevels;
  quirk: string | null;
}

export interface PortsResponse {
  as_of: string;
  count: number;
  ports: PortSummary[];
  freshness: Freshness;
}

/**
 * A flagged period: a run of consecutive days at one port flagged with the same kind,
 * described at its peak day.
 */
export interface Anomaly {
  port: string;
  key: string;
  /** The first day of the run. */
  date: string;
  /** The last day of the run (the same as `date` for a one-day run). */
  end_date: string;
  /**
   * The day the run peaked: the day `observed` and `expected` describe. Null when the snapshot
   * does not record it for a run of several days.
   */
  peak_date: string | null;
  /** Number of days in the run. */
  days: number;
  kind: string;
  score: number | null;
  /** The peak day's value: ships waiting, or ships at berth for the berth kinds. */
  observed: number | null;
  /** The peak day's reference: the threshold for the 95th-percentile rule, a recent median otherwise. */
  expected: number | null;
  explanation: string;
  event: string | null;
}

export interface PortStatusResponse extends PortSummary {
  freshness: Freshness;
  recent_anomalies: Anomaly[];
  /** Present for ports that are not monitored. */
  note?: string;
}

export interface QueuePoint {
  date: string;
  waiting: number | null;
  waiting_max: number | null;
  waiting_cargo: number | null;
  /** Ships tagged as container ships; absent in snapshots built before the tag existed. */
  waiting_container?: number | null;
  waiting_tanker: number | null;
  at_berth: number | null;
  berth_arrivals: number | null;
  wait_hours_mean: number | null;
}

export interface QueueStats {
  days: number;
  waiting_avg: number | null;
  waiting_peak: number | null;
  waiting_peak_date: string;
  at_berth_avg: number | null;
  days_with_queue: number;
}

export interface QueueResponse {
  port: string;
  key: string;
  start: string;
  end: string;
  /** Empty object when the window has no days with data. */
  stats: Partial<QueueStats>;
  series: QueuePoint[];
  freshness: Freshness;
}

export interface ForecastHorizon {
  date: string;
  horizon_days: number;
  p10: number | null;
  p50: number | null;
  p90: number | null;
  /** The method the gate chose at this horizon: the model's version or "baseline:<rule>". */
  model?: string;
}

export interface ForecastSummary {
  horizon_days: number;
  p50: number | null;
  /** Ships waiting on the data date the forecast starts from. */
  waiting_on_origin?: number | null;
  change_vs_today: number | null;
  direction: 'rising' | 'falling' | 'about flat' | string;
}

interface ForecastBase {
  port: string;
  key: string;
  /** The data date the forecast starts from. */
  origin: string;
  horizons: ForecastHorizon[];
  freshness: Freshness;
}

/** The interval each horizon publishes: which quantiles bound it and how much it should cover. */
export interface ForecastInterval {
  /** e.g. 80 for the p10 to p90 interval. */
  coverage_pct: number;
  /** Horizon field of the lower bound, e.g. "p10". */
  lower: string;
  /** Horizon field of the upper bound, e.g. "p90". */
  upper: string;
}

/**
 * Backtest of the served method at one horizon, for the port's size group, scored on the later
 * part of the backtest. The method is chosen on the whole backtest, that part included.
 */
export interface HorizonAccuracy {
  /** The method behind the median: "model" or a baseline's name, e.g. "ar1". */
  median: string;
  /** The method behind the interval: "model" (the model's interval, stretched to contain a baseline's median) or the baseline's name. */
  interval: string;
  /** Mean absolute error of the served median, in ships. */
  mae: number | null;
  /** The same for the AR(1) baseline. */
  mae_ar1: number | null;
  /** 1 − mae / mae_ar1: above 0 beats AR(1), 0 matches it. */
  skill_vs_ar1: number | null;
  /** Share of outcomes inside the served interval, 0 to 1. */
  coverage: number | null;
  /** Forecasts scored. */
  n: number;
  /** "<first> to <last>" target dates of the forecasts scored. */
  scored_on: string;
}

export interface ForecastAvailable extends ForecastBase {
  available: true;
  /** The method per run of horizons, e.g. "baseline:ar1 with gbm_quantile_cqr_v1 interval (days 1-14)". */
  model: string;
  /** The port-size group the gate decided this port's forecast in. */
  size_group?: string;
  target: string;
  interval: ForecastInterval;
  summary?: ForecastSummary;
  /** By horizon in days, as a string ("1" to "14"). */
  accuracy?: Record<string, HorizonAccuracy>;
}

export interface ForecastUnavailable extends ForecastBase {
  available: false;
  reason: string;
}

export type ForecastResponse = ForecastAvailable | ForecastUnavailable;

export type VesselClass = 'cargo' | 'tanker';

/** Ships of the class waiting at the port in the last observed hour, with the remaining-wait estimate. */
export interface WaitingNow {
  ships: number;
  /** Waiting too long for the model to judge, or again after a berth; left out of the expected figures. */
  ships_without_estimate: number;
  median_hours_waited: number | null;
  /** Of those ships, how many are expected to reach a berth within `horizon_hours`. */
  expected_to_berth: number | null;
  share_expected_to_berth: number | null;
  horizon_hours: number;
}

interface WaitBase {
  port: string;
  key: string;
  vessel_class: VesselClass;
  length_m: number | null;
  /** The data date the estimate is made from. */
  as_of: string;
  /** The day the estimate is for: a ship arriving the day after the data date. */
  arrival_date: string;
  /** Present when the remaining-wait model describes ships waiting on the data date. */
  waiting_now?: WaitingNow;
  freshness: Freshness;
}

export interface WaitAvailable extends WaitBase {
  available: true;
  /** No length was asked for, so `length_m` is a typical size. */
  length_assumed?: boolean;
  basis: string;
  probability_of_waiting: number | null;
  wait_hours_p50: number | null;
  wait_hours_p90: number | null;
  typical_wait_if_waiting_hours: number | null;
  n_history: number;
  queue_now: number | null;
}

/** No estimate: the model is not published, too few calls, or the port is not monitored or not modelled. */
export interface WaitUnavailable extends WaitBase {
  available: false;
  reason: string;
}

export type WaitTimeResponse = WaitAvailable | WaitUnavailable;

export interface Vessel {
  mmsi: number;
  name: string | null;
  class: VesselClass | string;
  length_m: number | null;
  /** "idle": waiting for over 30 days, so no longer counted in the queue figures. */
  state: 'waiting' | 'idle' | 'berth' | string;
  port: string;
  lat: number | null;
  lon: number | null;
  /** Waiting ships only, when the remaining-wait model describes this data date. */
  waited_hours?: number | null;
  /** Chance of reaching a berth at the port within 24 hours. */
  p_berth_24h?: number | null;
  /** Hours until that chance passes one half; null if not within 14 days. */
  hours_to_even?: number | null;
  /** Why some chances are missing for a waiting ship (too long already, again after a berth, or a port not modelled). */
  no_estimate_reason?: string | null;
}

interface VesselsBase {
  /** Last observed hour, "YYYY-MM-DD HH:MM:SS" (UTC, as in the NOAA archive); null with no ships. */
  as_of_hour: string | null;
  count: number;
  port: string | null;
  items: Vessel[];
  freshness: Freshness;
}

export interface VesselsAvailable extends VesselsBase {
  available: true;
}

/** The snapshot has no ship list: says nothing about how many ships were there. */
export interface VesselsUnavailable extends VesselsBase {
  available: false;
  reason: string;
}

export type VesselsResponse = VesselsAvailable | VesselsUnavailable;

export interface AnomaliesResponse {
  /** Flagged periods returned (at most the limit asked for), not flagged days. */
  count: number;
  /** All flagged periods that fit the filter, also those beyond the limit. */
  total: number;
  /** Display name of the port asked for, also when it was asked for by an alias; null for all ports. */
  port?: string | null;
  region?: string | null;
  /**
   * Newest first by start date. With `since`, the periods still under way on or after it,
   * including those that started earlier.
   */
  items: Anomaly[];
  /** false until anomaly flags are published. */
  available: boolean;
  freshness: Freshness;
}

export interface CompareRow extends PortSummary {
  forecast_7d_p50: number | null;
  forecast_direction: string | null;
  forecast_horizon_days?: number | null;
  wait_hours_p50: number | null;
  probability_of_waiting: number | null;
}

export interface CompareResponse {
  as_of: string;
  ports: CompareRow[];
  least_waiting: string | null;
  not_found: { query: string; candidates: string[] }[];
  freshness: Freshness;
}

/** A model card: whatever fields the training job wrote. */
export type ModelCard = Record<string, unknown>;

/** /models answers {} until model cards are published; the client normalises that. */
export interface ModelsResult {
  available: boolean;
  cards: Record<string, ModelCard>;
  reason?: string;
}

export interface ValidationPoint {
  date: string;
  port: string;
  segment: string;
  bts_awaiting_berth: number | null;
  waiting_cargo_mean: number | null;
  waiting_large_cargo_mean: number | null;
  /** Ships tagged as container ships by where they berth; the like-for-like count. */
  waiting_container_mean?: number | null;
}

export interface ValidationResponse {
  available: boolean;
  series: ValidationPoint[];
  /** Agreement statistics from the labels model card; empty until it is published. */
  agreement?: Record<string, unknown>[];
  freshness: Freshness;
}

export interface ExplainMatch {
  key: string;
  title: string;
  text: string;
  /** Repository path of the document with the full detail, e.g. docs/PLAN.md#6-data-sources. */
  source: string;
  score: number;
}

export interface ExplainResponse {
  topic: string;
  matches: ExplainMatch[];
}

export interface AdvisorToolCall {
  name: string | null;
  args: Record<string, unknown> | null;
  ok: boolean | null;
}

export interface Grounding {
  numbers_checked: number;
  ungrounded: string[];
  grounded: boolean;
}

export interface AdvisorAnswer {
  answer: string;
  intent: string;
  intent_confidence: number;
  ports: string[];
  /** "offline", "anthropic:<model>", or "offline (fallback from …)". */
  provider: string;
  tool_calls: AdvisorToolCall[];
  grounding: Grounding;
  fallback_used: boolean;
  fallback_reason: string | null;
  /** Data date of the figures used; null when no data was looked up. */
  as_of: string | null;
  session_id: string | null;
  usage: Record<string, number>;
}
