import { describe, expect, it } from 'vitest';
import {
  archiveJoins,
  countScale,
  gapThresholdDays,
  lineRuns,
  loneDays,
  markerDays,
  medianSpacingDays,
  monthTicks,
  spreadLabels,
  timeTicks,
  within,
} from './chart';
import { DAY_MS } from './display';
import { resolveSlots } from './misc';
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

const DAY_ONE = Date.UTC(2026, 6, 3);
/** Days by their number, counted from July 3, 2026, when every day is processed. */
const days = (...n: number[]) => n.map((d) => DAY_ONE + d * DAY_MS);
/** The same, counted from a day in the sampled years. */
const sampled = (...n: number[]) => n.map((d) => Date.UTC(2022, 0, 1) + d * DAY_MS);

describe('the strokes of a line', () => {
  it('stops at a missing day and at a missing figure', () => {
    const times = days(0, 1, 3, 4, 5);
    expect(lineRuns(times, [5, 6, 7, 8, 9], archiveJoins(times))).toEqual([[0, 1], [2, 3, 4]]);
    expect(lineRuns(times, [5, 6, 7, null, 9], archiveJoins(times))).toEqual([[0, 1], [2], [4]]);
  });

  it('keeps a real zero on the line', () => {
    const times = days(0, 1, 2);
    expect(lineRuns(times, [1, 0, 2], archiveJoins(times))).toEqual([[0, 1, 2]]);
  });

  it('joins sampled days up to three times their usual distance', () => {
    const times = sampled(0, 14, 28, 42, 80, 400, 414);
    expect(medianSpacingDays(times)).toBe(14);
    expect(gapThresholdDays(times)).toBe(42);
    expect(lineRuns(times, [1, 2, 3, 4, 5, 6, 7], archiveJoins(times))).toEqual([[0, 1, 2, 3, 4], [5, 6]]);
  });

  it('judges the daily years by themselves when the window also holds sampled days', () => {
    const times = [...sampled(0, 14, 28), ...days(0, 1, 5)];
    expect(lineRuns(times, [1, 1, 1, 1, 1, 1], archiveJoins(times))).toEqual([[0, 1, 2], [3, 4], [5]]);
  });
});

describe('the days with a dot of their own', () => {
  it('are none in daily data', () => {
    expect(loneDays(days(0, 1, 2, 3), [1, 2, 3, 4])).toEqual([]);
  });

  it('are all of them among sampled days', () => {
    expect(loneDays(sampled(0, 14, 28), [1, 2, 3])).toEqual([0, 1, 2]);
  });

  it('are a day whose neighbours have no figure', () => {
    expect(loneDays(days(0, 1, 2, 3, 9), [1, null, 3, null, 5])).toEqual([0, 2, 4]);
  });

  it('are none when there are no days', () => {
    expect(loneDays([], [])).toEqual([]);
    expect(markerDays([], [], 9, 50)).toEqual([]);
  });
});

describe('the markers of a port', () => {
  const times = days(...Array.from({ length: 90 }, (_, i) => i));
  const values = times.map(() => 1);

  it('stand a week apart, counted back from the last day', () => {
    const at = markerDays(times, values, 8.9, 50);
    expect(at).toHaveLength(13);
    expect(at.at(-1)).toBe(89);
    expect(at.at(-2)).toBe(82);
  });

  it('stand two weeks apart on a phone, seven in 90 days', () => {
    expect(markerDays(times, values, 3.4, 45)).toHaveLength(7);
  });

  it('are never on a day without a figure', () => {
    const gappy = values.map((v, i) => (i > 79 ? null : v));
    expect(Math.max(...markerDays(times, gappy, 8.9, 50))).toBe(79);
  });
});

describe('the axes', () => {
  it('counts from 0 in the first step that needs four steps or fewer', () => {
    expect(countScale([51.4, 72.7])).toEqual({ step: 20, top: 80 });
    expect(countScale([20.9], 5, [1, 2, 5, 10, 25])).toEqual({ step: 5, top: 25 });
  });

  it('does not make an empty port look busy', () => {
    expect(countScale([0, 0])).toEqual({ step: 1, top: 2 });
    expect(countScale([null])).toEqual({ step: 1, top: 2 });
  });

  it('names the first day, the months and the last day of a window of weeks', () => {
    const ticks = timeTicks(Date.UTC(2026, 6, 3), Date.UTC(2026, 8, 30), 812);
    expect(ticks.flatMap((tick) => tick.label ?? [])).toEqual(['Jul 3', 'Aug 1', 'Sep 1', 'Sep 30']);
  });

  it('leaves out a month that would meet the first or the last day', () => {
    const ticks = timeTicks(Date.UTC(2026, 6, 30), Date.UTC(2026, 9, 2), 302);
    expect(ticks.flatMap((tick) => tick.label ?? [])).toEqual(['Jul 30', 'Sep 1', 'Oct 2']);
  });

  it('names months in a year and only each January over many years', () => {
    const year = timeTicks(Date.UTC(2025, 9, 1), Date.UTC(2026, 8, 30), 812);
    expect(year.flatMap((tick) => tick.label ?? []).slice(0, 2)).toEqual(['Nov 2025', 'Jan 2026']);
    const all = monthTicks(Date.UTC(2021, 6, 27), Date.UTC(2026, 8, 30), 812);
    expect(all.flatMap((tick) => tick.label ?? [])).toEqual(['Jan 2022', 'Jan 2023', 'Jan 2024', 'Jan 2025', 'Jan 2026']);
  });

  it('can keep to quarters where there is room for months', () => {
    const [from, to] = [Date.UTC(2024, 0, 1), Date.UTC(2024, 11, 31)];
    expect(monthTicks(from, to, 812)).toHaveLength(12);
    expect(monthTicks(from, to, 812, { labelEvery: [6], minorEvery: 3 }).map(({ t, label }) => label ?? new Date(t).getUTCMonth())).toEqual(['Jan 2024', 3, 'Jul 2024', 9]);
  });
});

describe('labels at the line ends', () => {
  it('keeps them 16px apart, the lower one gives way', () => {
    expect(spreadLabels([100, 104, 200], 290)).toEqual([100, 116, 200]);
  });

  it('never puts one under the axis', () => {
    expect(spreadLabels([285, 288, 289], 290)).toEqual([258, 274, 290]);
  });

  it('moves a close pair apart around its middle', () => {
    expect(spreadLabels([104, 100], 290, 'middle')).toEqual([110, 94]);
  });
});

describe('joining days', () => {
  it('allows a distance and no more', () => {
    expect(within(21)(0, 21 * DAY_MS)).toBe(true);
    expect(within(21)(0, 22 * DAY_MS)).toBe(false);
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
