/**
 * The only module that talks to the DockWise API.
 *
 * Every call either resolves with a payload whose basic shape was checked, or rejects
 * with an ApiError whose `kind` says what went wrong, so a panel can tell "this port
 * does not exist" (404 with candidates) from "no snapshot is published" (503) from
 * "the API is down". A payload that says `available: false` is not an error: it is
 * returned as-is (forecasts, wait times, anomalies, validation) or normalised into the
 * same shape (model cards), and the UI shows it as "not published yet".
 */

import type {
  AdvisorAnswer,
  AnomaliesResponse,
  CompareResponse,
  ExplainResponse,
  ForecastResponse,
  HealthResponse,
  MetaResponse,
  ModelCard,
  ModelsResult,
  PortStatusResponse,
  PortsResponse,
  QueueResponse,
  ValidationResponse,
  VesselClass,
  VesselsResponse,
  WaitTimeResponse,
} from './types';

export const DEFAULT_API_BASE = 'http://127.0.0.1:8000';
export const API_PREFIX = '/api/v3';
const GET_TIMEOUT_MS = 20_000;
const CHAT_TIMEOUT_MS = 120_000;

/** API origin without a trailing slash; "" means the page's own origin (dev proxy). */
export function apiBase(): string {
  const raw = import.meta.env.VITE_API_BASE;
  if (raw === undefined || raw === null) return DEFAULT_API_BASE;
  const trimmed = String(raw).trim();
  if (trimmed === '' || trimmed === '/') return '';
  return trimmed.replace(/\/+$/, '');
}

/** Where requests go, in words, for error messages. */
export function describeApiBase(): string {
  const base = apiBase();
  if (base) return base;
  return typeof window !== 'undefined' ? `${window.location.origin} (same origin)` : 'the same origin';
}

export type QueryParams = Record<string, string | number | boolean | null | undefined>;

export function buildUrl(path: string, params?: QueryParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === null || value === undefined || value === '') continue;
    query.set(key, String(value));
  }
  const qs = query.toString();
  return `${apiBase()}${API_PREFIX}${path}${qs ? `?${qs}` : ''}`;
}

export type ApiErrorKind =
  | 'network' // no response at all (server down, CORS refused, DNS)
  | 'timeout' // no answer within the time limit
  | 'not_found' // 404 naming the port that could not be resolved, with candidates
  | 'no_snapshot' // 503: the API is up but no data snapshot is published
  | 'bad_request' // 400/422: the API rejected the parameters
  | 'http' // any other HTTP error, including 404 for a missing endpoint
  | 'bad_response'; // a 2xx answer that is not DockWise JSON

export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly path: string;
  /** Port names the API suggested (404 only). */
  readonly candidates: string[];
  /** The API's own `detail` text, when it sent one. */
  readonly detail: string | null;

  constructor(
    kind: ApiErrorKind,
    message: string,
    init: { path: string; status?: number | null; candidates?: string[]; detail?: string | null },
  ) {
    super(message);
    this.kind = kind;
    this.path = init.path;
    this.status = init.status ?? null;
    this.candidates = init.candidates ?? [];
    this.detail = init.detail ?? null;
  }
}

export function isApiError(error: unknown, kind?: ApiErrorKind): error is ApiError {
  return error instanceof ApiError && (kind === undefined || error.kind === kind);
}

// ── shape checks ────────────────────────────────────────────────────────────────
// Light on purpose: enough to notice that VITE_API_BASE points at something that is
// not the DockWise API, without re-implementing the schema.

type Json = Record<string, unknown>;

export function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const hasArray = (p: unknown, key: string) => isRecord(p) && Array.isArray(p[key]);
const hasString = (p: unknown, key: string) => isRecord(p) && typeof p[key] === 'string';
const hasBoolean = (p: unknown, key: string) => isRecord(p) && typeof p[key] === 'boolean';

/** The API's `detail` as one readable string (FastAPI sends a string or a list of errors). */
export function detailText(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  const detail = payload.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const parts = detail.map((item) => {
      if (!isRecord(item)) return String(item);
      const loc = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : undefined;
      const msg = typeof item.msg === 'string' ? item.msg : JSON.stringify(item);
      return loc !== undefined && loc !== 'body' ? `${String(loc)}: ${msg}` : msg;
    });
    return parts.join('; ') || null;
  }
  return null;
}

function httpError(status: number, payload: unknown, path: string): ApiError {
  const detail = detailText(payload);
  if (status === 404 && isRecord(payload) && Array.isArray(payload.candidates)) {
    const candidates = payload.candidates.filter((c): c is string => typeof c === 'string');
    return new ApiError('not_found', detail ?? 'No port matches that name.', { path, status, candidates, detail });
  }
  if (status === 503) {
    return new ApiError('no_snapshot', detail ?? 'No data snapshot is published yet.', { path, status, detail });
  }
  if (status === 400 || status === 422) {
    return new ApiError('bad_request', detail ?? 'The API rejected the request.', { path, status, detail });
  }
  if (status === 404) {
    return new ApiError(
      'http',
      `The API has no endpoint ${API_PREFIX}${path} (HTTP 404). Check that VITE_API_BASE points at the DockWise API.`,
      { path, status, detail },
    );
  }
  return new ApiError('http', detail ? `HTTP ${status}: ${detail}` : `The API answered HTTP ${status}.`, {
    path,
    status,
    detail,
  });
}

interface RequestOptions {
  params?: QueryParams;
  signal?: AbortSignal;
  method?: 'GET' | 'POST';
  body?: unknown;
  timeoutMs?: number;
  /** What the endpoint returns, for error messages ("port list"). */
  what: string;
  validate: (payload: unknown) => boolean;
}

async function request<T>(path: string, opts: RequestOptions): Promise<T> {
  const url = buildUrl(path, opts.params);
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, opts.timeoutMs ?? GET_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  if (opts.signal?.aborted) controller.abort();
  else opts.signal?.addEventListener('abort', forwardAbort, { once: true });

  const transportError = (error: unknown): unknown => {
    // Cancelled by the caller (TanStack Query on unmount or key change): pass the
    // abort through untouched so it is treated as a cancellation, not a failure.
    if (opts.signal?.aborted) return error;
    if (timedOut) {
      return new ApiError('timeout', `The API did not answer within ${Math.round((opts.timeoutMs ?? GET_TIMEOUT_MS) / 1000)} s.`, {
        path,
      });
    }
    return new ApiError('network', `Could not reach the DockWise API at ${describeApiBase()}.`, { path });
  };

  try {
    let response: Response;
    let text: string;
    try {
      response = await fetch(url, {
        method: opts.method ?? 'GET',
        headers: opts.body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: controller.signal,
      });
      text = await response.text();
    } catch (error) {
      throw transportError(error);
    }

    let payload: unknown;
    let parsed = false;
    if (text) {
      try {
        payload = JSON.parse(text);
        parsed = true;
      } catch {
        parsed = false;
      }
    }

    if (!response.ok) throw httpError(response.status, payload, path);
    if (!parsed || !opts.validate(payload)) {
      throw new ApiError('bad_response', `The API sent something other than the expected ${opts.what}.`, {
        path,
        status: response.status,
      });
    }
    return payload as T;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', forwardAbort);
  }
}

const enc = encodeURIComponent;

/** Model cards arrive as {} until published; turn that into an explicit unavailable state. */
export function normaliseModels(payload: Json): ModelsResult {
  const cards: Record<string, ModelCard> = {};
  for (const [name, card] of Object.entries(payload)) {
    if (isRecord(card)) cards[name] = card;
  }
  const available = Object.keys(cards).length > 0;
  return available ? { available, cards } : { available, cards, reason: 'No model cards are published in this snapshot yet.' };
}

/** The reason an `available: false` payload gives, or null when the payload has data. */
export function unavailableReason(payload: unknown, fallback = 'Not published yet.'): string | null {
  if (!isRecord(payload) || payload.available !== false) return null;
  return typeof payload.reason === 'string' && payload.reason ? payload.reason : fallback;
}

export interface QueueRange {
  days?: number;
  start?: string;
  end?: string;
}

export interface WaitTimeParams {
  vesselClass: VesselClass;
  lengthM?: number | null;
}

export interface AnomalyFilter {
  port?: string | null;
  region?: string | null;
  since?: string | null;
  limit?: number;
  /** Skip this many of the newest periods: the start of the next page. */
  offset?: number;
}

export const api = {
  health: (signal?: AbortSignal) =>
    request<HealthResponse>('/health', { signal, what: 'health status', validate: (p) => hasString(p, 'status') }),

  meta: (signal?: AbortSignal) =>
    request<MetaResponse>('/meta', {
      signal,
      what: 'snapshot description',
      validate: (p) => hasString(p, 'as_of') && isRecord(p) && isRecord(p.freshness),
    }),

  ports: (opts: { monitored?: boolean; region?: string | null } = {}, signal?: AbortSignal) =>
    request<PortsResponse>('/ports', {
      signal,
      params: { monitored: opts.monitored ?? true, region: opts.region },
      what: 'port list',
      validate: (p) => hasArray(p, 'ports') && hasString(p, 'as_of'),
    }),

  port: (port: string, signal?: AbortSignal) =>
    request<PortStatusResponse>(`/ports/${enc(port)}`, {
      signal,
      what: 'port status',
      validate: (p) => hasString(p, 'slug') && hasString(p, 'date') && isRecord(p) && isRecord(p.normal),
    }),

  queue: (port: string, range: QueueRange, signal?: AbortSignal) =>
    request<QueueResponse>(`/ports/${enc(port)}/queue`, {
      signal,
      params: { days: range.days, start: range.start, end: range.end },
      what: 'queue history',
      validate: (p) => hasArray(p, 'series') && hasString(p, 'start') && hasString(p, 'end'),
    }),

  forecast: (port: string, signal?: AbortSignal) =>
    request<ForecastResponse>(`/ports/${enc(port)}/forecast`, {
      signal,
      what: 'forecast',
      validate: (p) => hasBoolean(p, 'available') && hasArray(p, 'horizons') && hasString(p, 'origin'),
    }),

  waitTime: (port: string, params: WaitTimeParams, signal?: AbortSignal) =>
    request<WaitTimeResponse>(`/ports/${enc(port)}/wait-time`, {
      signal,
      params: { vessel_class: params.vesselClass, length_m: params.lengthM },
      what: 'waiting-time estimate',
      validate: (p) => hasBoolean(p, 'available') && hasString(p, 'as_of'),
    }),

  portVessels: (port: string, signal?: AbortSignal) =>
    request<VesselsResponse>(`/ports/${enc(port)}/vessels`, {
      signal,
      what: 'vessel list',
      validate: (p) => hasArray(p, 'items'),
    }),

  anomalies: (filter: AnomalyFilter = {}, signal?: AbortSignal) =>
    request<AnomaliesResponse>('/anomalies', {
      signal,
      params: {
        port: filter.port,
        region: filter.region,
        since: filter.since,
        limit: filter.limit,
        offset: filter.offset,
      },
      what: 'list of flagged periods',
      validate: (p) => hasArray(p, 'items') && hasBoolean(p, 'available'),
    }),

  compare: (ports: string[], signal?: AbortSignal) =>
    request<CompareResponse>('/compare', {
      signal,
      params: { ports: ports.join(',') },
      what: 'port comparison',
      validate: (p) => hasArray(p, 'ports') && hasArray(p, 'not_found'),
    }),

  models: async (signal?: AbortSignal): Promise<ModelsResult> =>
    normaliseModels(await request<Json>('/models', { signal, what: 'model cards', validate: isRecord })),

  validation: (signal?: AbortSignal) =>
    request<ValidationResponse>('/validation', {
      signal,
      what: 'validation series',
      validate: (p) => hasBoolean(p, 'available') && hasArray(p, 'series'),
    }),

  explain: (topic: string, signal?: AbortSignal) =>
    request<ExplainResponse>('/explain', {
      signal,
      params: { topic },
      what: 'method notes',
      validate: (p) => hasArray(p, 'matches'),
    }),

  advisorChat: (body: { message: string; sessionId: string | null }, signal?: AbortSignal) =>
    request<AdvisorAnswer>('/advisor/chat', {
      method: 'POST',
      signal,
      body: { message: body.message, session_id: body.sessionId },
      timeoutMs: CHAT_TIMEOUT_MS,
      what: 'advisor answer',
      validate: (p) => hasString(p, 'answer') && isRecord(p) && isRecord(p.grounding) && Array.isArray(p.tool_calls),
    }),
};
