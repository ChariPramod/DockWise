/** Helpers for time-series charts over sparse, sampled days. */

import { DAY_MS, parseIsoDate } from './display';

/**
 * The archive is processed for every day from this date; before it, for sampled days only
 * (61 days from 2021 to 2023, kept for the comparison with official counts).
 */
export const DAILY_FROM = '2024-01-01';

/** Whether a window starting on this day reaches back into the sampled years. */
export function includesSampledDays(startMs: number): boolean {
  return startMs < (parseIsoDate(DAILY_FROM) as number);
}

/** Median distance between consecutive timestamps, in days. */
export function medianSpacingDays(times: readonly number[]): number | null {
  if (times.length < 2) return null;
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i += 1) gaps.push(((times[i] as number) - (times[i - 1] as number)) / DAY_MS);
  gaps.sort((a, b) => a - b);
  const mid = Math.floor(gaps.length / 2);
  return gaps.length % 2 ? (gaps[mid] as number) : ((gaps[mid - 1] as number) + (gaps[mid] as number)) / 2;
}

/**
 * Gaps longer than this many days are left blank instead of being bridged by a line.
 * Sampled history (one day every 14) bridges up to 42 days; daily data up to 21.
 */
export function gapThresholdDays(times: readonly number[]): number {
  const spacing = medianSpacingDays(times) ?? 1;
  return Math.max(21, 3 * spacing);
}

/**
 * Insert a gap row (all values null) inside every gap longer than `maxGapDays`, so a
 * line with connectNulls off breaks there. Rows must be sorted by `t`.
 */
export function breakGaps<T extends { t: number }>(rows: readonly T[], maxGapDays: number, gapRow: (t: number) => T): T[] {
  const out: T[] = [];
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    if (prev && (row.t - prev.t) / DAY_MS > maxGapDays) out.push(gapRow(Math.round((prev.t + row.t) / 2)));
    out.push(row);
  });
  return out;
}

/** Number of distinct days covered by an inclusive window. */
export function windowDays(startMs: number, endMs: number): number {
  return Math.round((endMs - startMs) / DAY_MS) + 1;
}

/**
 * Tick positions for a UTC time axis: month starts (every 1, 2, 3, 6, 12 or 24 months)
 * for windows over ten weeks, otherwise weekly days.
 */
export function timeTicks(startMs: number, endMs: number, maxTicks = 6): { ticks: number[]; step: 'day' | 'month' } {
  const spanDays = (endMs - startMs) / DAY_MS;
  if (spanDays <= 70) {
    const stepDays = [1, 2, 7, 14, 28].find((d) => spanDays / d <= maxTicks) ?? 28;
    const ticks: number[] = [];
    for (let t = startMs; t <= endMs; t += stepDays * DAY_MS) ticks.push(t);
    return { ticks, step: 'day' };
  }
  const start = new Date(startMs);
  const end = new Date(endMs);
  const spanMonths = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  const step = [1, 2, 3, 6, 12, 24].find((m) => spanMonths / m <= maxTicks) ?? 24;
  const ticks: number[] = [];
  let year = start.getUTCFullYear();
  let month = start.getUTCMonth() + 1; // first month start after the window opens
  if (month > 11) {
    month = 0;
    year += 1;
  }
  for (;;) {
    const t = Date.UTC(year, month, 1);
    if (t > endMs) break;
    if ((year * 12 + month) % step === 0) ticks.push(t);
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  return { ticks, step: 'month' };
}

/** Upper bound for a count axis: a little headroom, never below `min`. */
export function niceMax(values: readonly (number | null | undefined)[], min = 1): number {
  const finite = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const top = finite.length ? Math.max(...finite) : 0;
  return Math.max(min, Math.ceil(top * 1.1));
}
