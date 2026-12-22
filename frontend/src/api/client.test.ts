import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, mockApi } from '../test/http';
import { freshness, portsResponse, savannah } from '../test/fixtures';
import { api, ApiError, apiBase, buildUrl, detailText, isApiError, normaliseModels, unavailableReason } from './client';
import { describeError } from './errors';
import { shouldRetry } from './queryClient';

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error('expected the call to fail');
}

afterEach(() => {
  vi.useRealTimers();
});

describe('API base and URLs', () => {
  it('defaults to the local API', () => {
    vi.stubEnv('VITE_API_BASE', undefined as unknown as string);
    expect(apiBase()).toBe('http://127.0.0.1:8000');
  });

  it('uses VITE_API_BASE without a trailing slash, and "/" for the same origin', () => {
    vi.stubEnv('VITE_API_BASE', 'https://api.example.test/');
    expect(apiBase()).toBe('https://api.example.test');
    expect(buildUrl('/ports', { monitored: true, region: null })).toBe('https://api.example.test/api/v3/ports?monitored=true');
    vi.stubEnv('VITE_API_BASE', '/');
    expect(buildUrl('/meta')).toBe('/api/v3/meta');
  });

  it('sends the documented query parameters', async () => {
    vi.stubEnv('VITE_API_BASE', 'http://api.test');
    const fetchMock = mockApi({
      '/ports/savannah/wait-time': { available: false, reason: 'not yet', as_of: '2025-03-18', arrival_date: '2025-03-19' },
      '/compare': { as_of: '2025-03-18', ports: [], least_waiting: null, not_found: [], freshness },
      '/anomalies': { count: 0, items: [], available: false, freshness },
    });
    await api.waitTime('savannah', { vesselClass: 'tanker', lengthM: 250 });
    await api.compare(['savannah', 'charleston']);
    await api.anomalies({ port: 'savannah', since: '2025-01-01', limit: 200 });
    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(urls).toEqual([
      'http://api.test/api/v3/ports/savannah/wait-time?vessel_class=tanker&length_m=250',
      'http://api.test/api/v3/compare?ports=savannah%2Ccharleston',
      'http://api.test/api/v3/anomalies?port=savannah&since=2025-01-01&limit=200',
    ]);
  });

  it('posts advisor messages with the session id', async () => {
    const fetchMock = mockApi({ '/advisor/chat': { answer: 'ok', provider: 'offline', grounding: {}, tool_calls: [] } });
    await api.advisorChat({ message: 'Hello', sessionId: 'abc' });
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ message: 'Hello', session_id: 'abc' });
  });
});

describe('API errors', () => {
  it('turns a 404 with candidates into not_found, keeping the suggestions', async () => {
    mockApi({
      '/ports/savanah': () => jsonResponse({ detail: "no port matches 'savanah'", candidates: ['Savannah', 'Seattle'] }, 404),
    });
    const error = await rejection(api.port('savanah'));
    expect(error.kind).toBe('not_found');
    expect(error.status).toBe(404);
    expect(error.candidates).toEqual(['Savannah', 'Seattle']);
    expect(isApiError(error, 'not_found')).toBe(true);
    expect(describeError(error).title).toBe('No matching port');
  });

  it('treats a 404 without candidates as a wrong API address, not a missing port', async () => {
    mockApi({});
    const error = await rejection(api.meta());
    expect(error.kind).toBe('http');
    expect(error.message).toContain('VITE_API_BASE');
  });

  it('turns a 503 into no_snapshot', async () => {
    mockApi({ '/ports': () => jsonResponse({ detail: 'no serving snapshot at data/serving/current' }, 503) });
    const error = await rejection(api.ports());
    expect(error.kind).toBe('no_snapshot');
    expect(error.detail).toContain('no serving snapshot');
    expect(describeError(error).title).toBe('No data snapshot is published');
  });

  it('reads FastAPI validation errors (422)', async () => {
    mockApi({
      '/ports/savannah/wait-time': () =>
        jsonResponse({ detail: [{ loc: ['query', 'length_m'], msg: 'Input should be less than or equal to 500', type: 'x' }] }, 422),
    });
    const error = await rejection(api.waitTime('savannah', { vesselClass: 'cargo', lengthM: 9000 }));
    expect(error.kind).toBe('bad_request');
    expect(error.message).toBe('length_m: Input should be less than or equal to 500');
  });

  it('reports other HTTP failures with their status', async () => {
    mockApi({ '/meta': () => new Response('Internal Server Error', { status: 500 }) });
    const error = await rejection(api.meta());
    expect(error.kind).toBe('http');
    expect(error.status).toBe(500);
  });

  it('reports an unreachable API as a network error that names the address', async () => {
    vi.stubEnv('VITE_API_BASE', 'http://127.0.0.1:9');
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    const error = await rejection(api.ports());
    expect(error.kind).toBe('network');
    expect(error.message).toContain('http://127.0.0.1:9');
    expect(describeError(error).hint).toContain('uv run dockwise serve api');
  });

  it('rejects a 200 that is not DockWise JSON', async () => {
    mockApi({
      '/ports': () => new Response('<!doctype html><title>Some other app</title>', { status: 200 }),
      '/meta': { hello: 'world' },
    });
    expect((await rejection(api.ports())).kind).toBe('bad_response');
    expect((await rejection(api.meta())).kind).toBe('bad_response');
  });

  it('times out instead of waiting forever', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      ),
    );
    const pending = rejection(api.meta());
    await vi.advanceTimersByTimeAsync(20_001);
    expect((await pending).kind).toBe('timeout');
  });

  it('passes a caller cancellation through untouched', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      ),
    );
    const controller = new AbortController();
    const pending = api.meta(controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('does not retry errors that a retry cannot fix', () => {
    const make = (kind: ApiError['kind'], status: number | null = null) => new ApiError(kind, 'x', { path: '/x', status });
    expect(shouldRetry(0, make('not_found', 404))).toBe(false);
    expect(shouldRetry(0, make('no_snapshot', 503))).toBe(false);
    expect(shouldRetry(0, make('bad_request', 422))).toBe(false);
    expect(shouldRetry(0, make('network'))).toBe(true);
    expect(shouldRetry(2, make('network'))).toBe(false);
    expect(shouldRetry(0, make('http', 502))).toBe(true);
  });

  it('explains FastAPI detail strings and lists', () => {
    expect(detailText({ detail: 'give between 2 and 8 ports' })).toBe('give between 2 and 8 ports');
    expect(detailText({ detail: [{ loc: ['body', 'message'], msg: 'Field required' }] })).toBe('message: Field required');
    expect(detailText('oops')).toBeNull();
  });
});

describe('"not available" payloads are data, not errors', () => {
  it('returns an unavailable forecast as-is, with its reason', async () => {
    const payload = {
      port: 'Savannah',
      key: 'Savannah',
      origin: '2025-03-18',
      available: false,
      horizons: [],
      freshness,
      reason: 'no forecast is published for this port',
    };
    mockApi({ '/ports/savannah/forecast': payload });
    const forecast = await api.forecast('savannah');
    expect(forecast.available).toBe(false);
    expect(unavailableReason(forecast)).toBe('no forecast is published for this port');
  });

  it('returns an unavailable wait-time estimate as-is', async () => {
    mockApi({
      '/ports/savannah/wait-time': {
        port: 'Savannah',
        key: 'Savannah',
        vessel_class: 'cargo',
        length_m: 300.0,
        as_of: '2025-03-18',
        arrival_date: '2025-03-19',
        available: false,
        freshness,
        reason: 'waiting-time model not published yet',
      },
    });
    const wait = await api.waitTime('savannah', { vesselClass: 'cargo', lengthM: 300 });
    expect(wait.available).toBe(false);
    expect(unavailableReason(wait)).toBe('waiting-time model not published yet');
  });

  it('returns a missing ship list as unavailable, not as an empty port', async () => {
    mockApi({
      '/ports/savannah/vessels': {
        as_of_hour: null,
        count: 0,
        port: 'Savannah',
        items: [],
        available: false,
        reason: 'the ship positions are not part of this snapshot',
        freshness,
      },
    });
    const vessels = await api.portVessels('savannah');
    expect(vessels.available).toBe(false);
    expect(unavailableReason(vessels)).toBe('the ship positions are not part of this snapshot');
  });

  it('returns unpublished anomalies and validation as unavailable', async () => {
    mockApi({
      '/anomalies': { count: 0, items: [], available: false, freshness },
      '/validation': { available: false, series: [], freshness },
    });
    expect((await api.anomalies({})).available).toBe(false);
    expect((await api.validation()).available).toBe(false);
    expect(unavailableReason({ available: false })).toBe('Not published yet.');
    expect(unavailableReason({ available: true })).toBeNull();
  });

  it('normalises an empty model-card object into an explicit unavailable state', async () => {
    mockApi({ '/models': {} });
    const models = await api.models();
    expect(models.available).toBe(false);
    expect(models.reason).toMatch(/no model cards/i);
    expect(normaliseModels({ forecast: { model: 'lightgbm' }, junk: 3 })).toEqual({
      available: true,
      cards: { forecast: { model: 'lightgbm' } },
    });
  });

  it('keeps null figures null', async () => {
    mockApi({ '/ports': { ...portsResponse, ports: [{ ...savannah, waiting: null, status: null }] } });
    const ports = await api.ports();
    expect(ports.ports[0]?.waiting).toBeNull();
    expect(ports.ports[0]?.status).toBeNull();
  });
});
