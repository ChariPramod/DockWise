import { describe, expect, it } from 'vitest';
import type { Anomaly } from '../../api/types';
import { firstNewRow, firstRows, groupByMonth, hasMore, monthNote, rowsShown, showMore } from './months';

function period(date: string, extra: Partial<Anomaly> = {}): Anomaly {
  return {
    port: 'Savannah',
    key: 'Savannah',
    date,
    end_date: date,
    peak_date: date,
    days: 1,
    kind: 'queue_above_95th_percentile',
    score: 1,
    observed: 12,
    expected: 10,
    explanation: '',
    event: null,
    ...extra,
  };
}

/** `n` periods of one month, newest first. */
const month = (key: string, n: number) => Array.from({ length: n }, (_, i) => period(`${key}-${String(28 - (i % 28)).padStart(2, '0')}`));

describe('months of flagged periods', () => {
  it('opens with 10 rows of the newest month and 4 of the next', () => {
    const months = groupByMonth([...month('2026-09', 36), ...month('2026-08', 20), ...month('2026-07', 5)], false);
    expect(firstRows(months)).toEqual({ '2026-09': 10, '2026-08': 4 });
  });

  it('opens with as many short months as it takes, for one port', () => {
    const months = groupByMonth(['2026-09', '2026-06', '2026-02', '2025-11'].flatMap((key) => month(key, 2)), true);
    const shown = firstRows(months);
    expect(rowsShown(months, shown)).toBe(8);
    expect(hasMore(months, shown, true)).toBe(false);
  });

  it('"Show more" opens the rest of the last month, then the next one', () => {
    const months = groupByMonth([...month('2026-09', 12), ...month('2026-08', 20), ...month('2026-07', 25), ...month('2026-06', 3)], true);
    const first = firstRows(months);
    const second = showMore(months, first);
    // 16 rows were left of August: they come alone.
    expect(second).toEqual({ shown: { '2026-09': 10, '2026-08': 20 }, short: false });
    const third = showMore(months, second.shown);
    expect(third).toEqual({ shown: { '2026-09': 10, '2026-08': 20, '2026-07': 10 }, short: false });
    expect(firstNewRow(months, second.shown, third.shown)?.date).toBe('2026-07-28');
  });

  it('asks for older periods while the last loaded month may go on', () => {
    const loaded = groupByMonth([...month('2026-09', 10), ...month('2026-08', 6)], false);
    expect(showMore(loaded, firstRows(loaded)).short).toBe(true);
    const all = groupByMonth([...month('2026-09', 10), ...month('2026-08', 6)], true);
    expect(showMore(all, firstRows(all)).shown).toEqual({ '2026-09': 10, '2026-08': 6 });
  });

  it('counts a month only once all of it is loaded', () => {
    const items = [
      period('2026-08-31', { end_date: '2026-09-01', days: 2 }),
      period('2026-08-20', { event: 'Fog' }),
      period('2026-08-03'),
      period('2026-07-30'),
    ];
    const [august, july] = groupByMonth(items, false);
    expect(monthNote(august!, 3)).toBe('3 periods. 1 coincides with a listed event. The first one ran into September.');
    expect(monthNote(august!, 2)).toBe('3 periods, the newest 2 shown. 1 coincides with a listed event. The first one ran into September.');
    expect(monthNote(july!, 1)).toBe('The newest 1 shown.');
    expect(monthNote(groupByMonth(items, true)[1]!, 1)).toBe('1 period.');
  });
});
