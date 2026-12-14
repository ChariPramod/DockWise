import { describe, expect, it } from 'vitest';
import { breakGaps, gapThresholdDays, medianSpacingDays } from './chart';
import { DAY_MS } from './display';
import { docsHref, resolveSlots } from './misc';
import { loadSessionId, newSessionId, resetSession } from './session';

describe('resolveSlots', () => {
  it('keeps the colour of ports that stay selected when another is removed', () => {
    const first = resolveSlots(['a', 'b', 'c'], {});
    expect(first).toEqual({ a: 0, b: 1, c: 2 });
    const afterRemove = resolveSlots(['a', 'c'], { a: 0, c: 2 });
    expect(afterRemove).toEqual({ a: 0, c: 2 });
    const afterAdd = resolveSlots(['a', 'c', 'd'], afterRemove);
    expect(afterAdd).toEqual({ a: 0, c: 2, d: 1 });
  });
});

describe('docsHref', () => {
  it('links docs only when an http(s) base is configured', () => {
    expect(docsHref('docs/PLAN.md#6-data-sources', 'https://example.test/repo/blob/main/')).toBe(
      'https://example.test/repo/blob/main/docs/PLAN.md#6-data-sources',
    );
    expect(docsHref('docs/PLAN.md', undefined)).toBeNull();
    expect(docsHref('docs/PLAN.md', 'javascript:alert(1)')).toBeNull();
  });
});

describe('chart gaps', () => {
  const days = (...n: number[]) => n.map((d) => d * DAY_MS);
  it('breaks a line across gaps much longer than the usual spacing', () => {
    const ts = days(0, 14, 28, 42, 400, 414);
    expect(medianSpacingDays(ts)).toBe(14);
    expect(gapThresholdDays(ts)).toBe(42);
    const rows = breakGaps(
      ts.map((t) => ({ t })),
      gapThresholdDays(ts),
      (t) => ({ t, gap: true as const }),
    );
    expect(rows.filter((r) => 'gap' in r)).toHaveLength(1);
  });
});

describe('advisor session id', () => {
  it('creates a v4 UUID, keeps it for the tab and replaces it on reset', () => {
    expect(newSessionId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const id = loadSessionId();
    expect(loadSessionId()).toBe(id);
    const next = resetSession();
    expect(next).not.toBe(id);
    expect(loadSessionId()).toBe(next);
  });
});
