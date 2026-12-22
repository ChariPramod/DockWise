// @vitest-environment node
/**
 * Contract check against a running DockWise API: calls every endpoint through the same
 * client the pages use and checks that the payloads have the shapes the UI reads.
 *
 *   DOCKWISE_LIVE_API=http://127.0.0.1:8000 npm run test:live
 *
 * Skipped unless DOCKWISE_LIVE_API is set. Read-only apart from one advisor question.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { comparisons, COMPARED_SERIES } from '../pages/methods/comparisons';
import { COUNTING_RULES, countingRules } from '../pages/methods/countingRules';
import { MODEL_NOTES } from '../pages/methods/modelNotes';
import { api, ApiError } from './client';
import type { PortSummary } from './types';

declare const process: { env: Record<string, string | undefined> };
const LIVE = process.env.DOCKWISE_LIVE_API;

const STATUS = [null, 'normal', 'elevated', 'high'];
const numberOrNull = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v));
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const nextDay = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error('expected an API error');
}

function expectPortSummary(p: PortSummary, asOf: string) {
  expect(typeof p.port).toBe('string');
  expect(typeof p.key).toBe('string');
  expect(p.slug).toMatch(/^[a-z0-9-]+$/);
  expect(typeof p.region).toBe('string');
  expect(typeof p.monitored).toBe('boolean');
  expect(p.date).toBe(asOf);
  expect(STATUS).toContain(p.status);
  for (const v of [p.waiting, p.at_berth, p.waiting_7d_avg, p.change_vs_prior_7d, p.vs_normal_pct, p.lat, p.lon]) {
    expect(numberOrNull(v)).toBe(true);
  }
  for (const v of [p.normal.waiting_median, p.normal.waiting_p75, p.normal.waiting_p90, p.normal.waiting_mean, p.normal.at_berth_mean]) {
    expect(numberOrNull(v)).toBe(true);
  }
  expect(p.quirk === null || typeof p.quirk === 'string').toBe(true);
}

describe.skipIf(!LIVE)('live API contract', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_BASE', LIVE as string);
  });

  it('health and meta', async () => {
    const health = await api.health();
    expect(health.status).toBe('ok');
    const meta = await api.meta();
    expect(meta.as_of).toMatch(isoDate);
    expect(meta.first_day).toMatch(isoDate);
    expect(meta.freshness.data_through).toBe(meta.as_of);
    expect(typeof meta.freshness.days_old).toBe('number');
    expect(typeof meta.freshness.note).toBe('string');
    expect(typeof meta.ports_monitored).toBe('number');
    for (const t of Object.values(meta.tables)) {
      expect(typeof t.rows).toBe('number');
      expect(typeof t.available).toBe('boolean');
    }
    for (const s of Object.values(meta.sources)) expect(typeof s).toBe('string');
    for (const m of Object.values(meta.models)) expect(m === null || typeof m === 'string').toBe(true);
  });

  it('ports list (monitored and all)', async () => {
    const meta = await api.meta();
    const ports = await api.ports({ monitored: true });
    expect(ports.count).toBe(ports.ports.length);
    expect(ports.count).toBe(meta.ports_monitored);
    for (const p of ports.ports) {
      expectPortSummary(p, ports.as_of);
      expect(p.monitored).toBe(true);
    }
    const all = await api.ports({ monitored: false });
    expect(all.count).toBeGreaterThanOrEqual(ports.count);
    const region = ports.ports[0]?.region as string;
    const inRegion = await api.ports({ monitored: true, region });
    expect(inRegion.ports.every((p) => p.region === region)).toBe(true);
  });

  it('port status, by slug and by an unknown name', async () => {
    const status = await api.port('savannah');
    expectPortSummary(status, status.date);
    expect(Array.isArray(status.recent_anomalies)).toBe(true);
    expect(status.freshness.data_through).toBe(status.date);

    // An unknown name is a 404 with (possibly empty) candidates: the page shows "no matching port".
    const missing = await apiError(api.port('atlantis'));
    expect(missing.kind).toBe('not_found');
    expect(Array.isArray(missing.candidates)).toBe(true);

    // A misspelling either resolves (the page then redirects to the canonical slug) or is
    // a 404 that suggests the right port; the resolver has done both.
    try {
      const typo = await api.port('savanah');
      expect(typo.slug).toBe('savannah');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).kind).toBe('not_found');
      expect((error as ApiError).candidates).toContain('Savannah');
    }

    // Aliases resolve to the canonical slug.
    expect((await api.port('LA-LB')).slug).toBe('los-angeles-long-beach');
  });

  it('queue history for each window the UI offers', async () => {
    const meta = await api.meta();
    for (const range of [{ days: 90 }, { days: 365 }, { start: meta.first_day }]) {
      const q = await api.queue('savannah', range);
      expect(q.start).toMatch(isoDate);
      expect(q.end).toBe(meta.as_of);
      for (const point of q.series) {
        expect(point.date >= q.start && point.date <= q.end).toBe(true);
        for (const v of [point.waiting, point.waiting_max, point.waiting_cargo, point.waiting_tanker, point.at_berth, point.berth_arrivals, point.wait_hours_mean]) {
          expect(numberOrNull(v)).toBe(true);
        }
      }
      if (q.series.length) expect(typeof q.stats.waiting_avg === 'number' || q.stats.waiting_avg === null).toBe(true);
    }
    const all = await api.queue('savannah', { start: meta.first_day });
    expect(all.series[0]?.date).toBe(meta.first_day);
  });

  it('forecast: available with horizons, or unavailable with a reason', async () => {
    const f = await api.forecast('savannah');
    expect(f.origin).toMatch(isoDate);
    if (f.available) {
      expect(f.horizons.length).toBeGreaterThan(0);
      for (const h of f.horizons) {
        expect(h.date).toMatch(isoDate);
        expect(typeof h.horizon_days).toBe('number');
        for (const v of [h.p10, h.p50, h.p90]) expect(numberOrNull(v)).toBe(true);
      }
      expect(typeof f.interval.coverage_pct).toBe('number');
      expect(typeof f.interval.lower).toBe('string');
      expect(typeof f.interval.upper).toBe('string');
      // The served method's backtest by horizon, scored on its later part.
      for (const [horizon, a] of Object.entries(f.accuracy ?? {})) {
        expect(horizon).toMatch(/^\d+$/);
        expect(typeof a.median).toBe('string');
        expect(typeof a.interval).toBe('string');
        for (const v of [a.mae, a.mae_ar1, a.skill_vs_ar1, a.coverage]) expect(numberOrNull(v)).toBe(true);
        if (a.coverage !== null) expect(a.coverage >= 0 && a.coverage <= 1).toBe(true);
        expect(typeof a.n).toBe('number');
        expect(a.scored_on).toMatch(/^\d{4}-\d{2}-\d{2} to \d{4}-\d{2}-\d{2}$/);
      }
    } else {
      expect(typeof f.reason).toBe('string');
      expect(f.horizons).toEqual([]);
    }
  });

  it('wait-time estimate for both classes, and the length limits', async () => {
    for (const params of [{ vesselClass: 'cargo' as const, lengthM: 300 }, { vesselClass: 'tanker' as const }]) {
      const w = await api.waitTime('savannah', params);
      expect(w.as_of).toMatch(isoDate);
      expect(w.arrival_date).toBe(nextDay(w.as_of));
      expect(w.vessel_class).toBe(params.vesselClass);
      if (w.available) {
        for (const v of [w.probability_of_waiting, w.wait_hours_p50, w.wait_hours_p90]) expect(numberOrNull(v)).toBe(true);
      } else {
        expect(typeof w.reason).toBe('string');
      }
    }
    expect((await apiError(api.waitTime('savannah', { vesselClass: 'cargo', lengthM: 451 }))).kind).toBe('bad_request');
    expect((await apiError(api.waitTime('savannah', { vesselClass: 'cargo', lengthM: 19 }))).kind).toBe('bad_request');
  });

  it('ships at the last observed hour', async () => {
    const v = await api.portVessels('savannah');
    expect(typeof v.available).toBe('boolean');
    if (!v.available) expect(typeof v.reason).toBe('string');
    expect(v.count).toBe(v.items.length);
    if (v.items.length) expect(v.as_of_hour).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
    for (const item of v.items) {
      expect(typeof item.mmsi).toBe('number');
      expect(['waiting', 'idle', 'berth']).toContain(item.state);
      expect(numberOrNull(item.length_m)).toBe(true);
      expect(numberOrNull(item.lat)).toBe(true);
    }
  });

  it('flagged periods', async () => {
    const a = await api.anomalies({ limit: 5 });
    expect(typeof a.available).toBe('boolean');
    expect(a.freshness.data_through).toMatch(isoDate);
    expect(a.count).toBe(a.items.length);
    expect(a.total).toBeGreaterThanOrEqual(a.count);
    for (const item of a.items) {
      expect(item.date).toMatch(isoDate);
      expect(item.end_date).toMatch(isoDate);
      expect(item.date <= item.end_date).toBe(true);
      expect(Number.isInteger(item.days) && item.days >= 1).toBe(true);
      // A one-day period peaks on its day; a longer one may not record its peak (null).
      if (item.days === 1) expect(item.peak_date).toBe(item.date);
      if (item.peak_date !== null) {
        expect(item.peak_date).toMatch(isoDate);
        expect(item.date <= item.peak_date && item.peak_date <= item.end_date).toBe(true);
      }
      expect(typeof item.explanation).toBe('string');
    }
    const byPort = await api.anomalies({ port: 'savannah', limit: 5 });
    expect(byPort.items.every((i) => i.key === 'Savannah')).toBe(true);
    const secondPage = await api.anomalies({ limit: 2, offset: 2 });
    expect(secondPage.items).toEqual(a.items.slice(2, 4));
    const gulf = await api.anomalies({ region: 'Gulf Coast', limit: 5 });
    expect(gulf.total).toBeLessThanOrEqual(a.total);
    // `since` lists the periods still under way on or after it, also those that started before it.
    const last = a.items.find((i) => i.end_date > i.date);
    if (last) {
      const under = await api.anomalies({ port: last.key, since: last.end_date, limit: 500 });
      expect(under.items.every((i) => i.end_date >= last.end_date)).toBe(true);
      expect(under.items.some((i) => i.date === last.date && i.kind === last.kind)).toBe(true);
    }
  });

  it('a port that is not monitored: no status, forecast or wait estimate', async () => {
    const quiet = (await api.ports({ monitored: false })).ports.find((p) => !p.monitored);
    if (!quiet) return;
    const status = await api.port(quiet.slug);
    expect(status.status).toBeNull();
    expect(typeof status.note).toBe('string');
    const wait = await api.waitTime(quiet.slug, { vesselClass: 'cargo' });
    expect(wait.available).toBe(false);
    if (!wait.available) expect(typeof wait.reason).toBe('string');
    expect((await api.forecast(quiet.slug)).available).toBe(false);
  });

  it('compare, including an unknown port and too few ports', async () => {
    const c = await api.compare(['savannah', 'charleston']);
    expect(c.ports.map((p) => p.slug)).toEqual(['savannah', 'charleston']);
    for (const row of c.ports) {
      expectPortSummary(row, c.as_of);
      for (const v of [row.forecast_7d_p50, row.wait_hours_p50, row.probability_of_waiting]) expect(numberOrNull(v)).toBe(true);
    }
    const partial = await api.compare(['savannah', 'atlantis']);
    expect(partial.ports).toHaveLength(1);
    expect(partial.not_found[0]?.query).toBe('atlantis');
    expect((await apiError(api.compare(['savannah']))).kind).toBe('bad_request');
  });

  it('model cards and validation', async () => {
    const models = await api.models();
    expect(typeof models.available).toBe('boolean');
    if (!models.available) expect(models.reason).toBeTruthy();
    const v = await api.validation();
    expect(typeof v.available).toBe('boolean');
    expect(v.freshness.data_through).toMatch(isoDate);
    for (const p of v.series) {
      expect(p.date).toMatch(isoDate);
      expect(typeof p.port).toBe('string');
      expect(typeof p.segment).toBe('string');
      for (const x of [p.bts_awaiting_berth, p.waiting_cargo_mean, p.waiting_large_cargo_mean]) expect(numberOrNull(x)).toBe(true);
      if (p.waiting_container_mean !== undefined) expect(numberOrNull(p.waiting_container_mean)).toBe(true);
    }
    if (v.available) expect(Array.isArray(v.agreement)).toBe(true);
  });

  it('the sentences typed on the Methods page fit the published models and rules', async () => {
    const { available, cards } = await api.models();
    if (!available) return;
    expect(countingRules(cards.labels)).toEqual(COUNTING_RULES);
    for (const note of MODEL_NOTES) {
      const card = cards[note.key] ?? {};
      expect(card.version, note.key).toBe(note.version);
      expect(note.result(card), note.key).toBeTruthy();
      expect(note.limits(card), note.key).toBeTruthy();
    }
    expect(comparisons(await api.validation()).map((row) => row.key)).toEqual(COMPARED_SERIES.map((series) => series.key));
  });

  it('explain answers with matches and their source', async () => {
    const { matches } = await api.explain('Ships waiting');
    expect(matches[0]?.key).toBe('waiting');
    expect(typeof matches[0]?.source).toBe('string');
  });

  it('advisor answers with grounding, provider and data date', async () => {
    const answer = await api.advisorChat({ message: 'How many ships are waiting at Savannah?', sessionId: 'frontend-contract-test' });
    expect(typeof answer.answer).toBe('string');
    expect(typeof answer.provider).toBe('string');
    expect(typeof answer.grounding.numbers_checked).toBe('number');
    expect(Array.isArray(answer.grounding.ungrounded)).toBe(true);
    expect(typeof answer.grounding.grounded).toBe('boolean');
    expect(typeof answer.fallback_used).toBe('boolean');
    expect(answer.as_of === null || isoDate.test(answer.as_of)).toBe(true);
    for (const call of answer.tool_calls) expect(call.name === null || typeof call.name === 'string').toBe(true);
    expect((await apiError(api.advisorChat({ message: '', sessionId: null }))).kind).toBe('bad_request');
  });
});
