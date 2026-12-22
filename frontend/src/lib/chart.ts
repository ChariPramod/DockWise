/** The geometry of the charts over days: scales, ticks, and where a line may join two days. */

import { DAY_MS, formatTick, isMissing, parseIsoDate } from './display';

type Values = readonly (number | null | undefined)[];

/**
 * The archive is processed for every day from this date; before it, for sampled days only
 * (61 days from 2021 to 2023, kept for the comparison with official counts).
 */
export const DAILY_FROM = '2024-01-01';
const DAILY_FROM_MS = Date.UTC(2024, 0, 1);

/** Whether a window starting on this day reaches back into the sampled years. */
export function includesSampledDays(startMs: number): boolean {
  return startMs < DAILY_FROM_MS;
}

/** Number of days in a window, its first and last day included. */
export function windowDays(startMs: number, endMs: number): number {
  return Math.round((endMs - startMs) / DAY_MS) + 1;
}

// ── lines ───────────────────────────────────────────────────────────────────────

/** Median distance between consecutive timestamps, in days. */
export function medianSpacingDays(times: readonly number[]): number | null {
  if (times.length < 2) return null;
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i += 1) gaps.push(((times[i] as number) - (times[i - 1] as number)) / DAY_MS);
  gaps.sort((a, b) => a - b);
  const mid = Math.floor(gaps.length / 2);
  return gaps.length % 2 ? (gaps[mid] as number) : ((gaps[mid - 1] as number) + (gaps[mid] as number)) / 2;
}

/** Between sampled days a line crosses up to 21 days, or three times their usual distance. */
export function gapThresholdDays(times: readonly number[]): number {
  return Math.max(21, 3 * (medianSpacingDays(times) ?? 1));
}

type Joins = (from: number, to: number) => boolean;

/** Joins two days that are at most so many days apart. */
export function within(days: number): Joins {
  return (from, to) => to - from <= days * DAY_MS;
}

/**
 * Which neighbouring days of the archive a line may join. From 2024 on every day is
 * processed, so one missing day is a gap. Before that the days are samples, weeks apart.
 */
export function archiveJoins(times: readonly number[]): Joins {
  const sampled = within(gapThresholdDays(times.filter((t) => t < DAILY_FROM_MS)));
  const nextDay = within(1);
  return (from, to) => (from >= DAILY_FROM_MS ? nextDay(from, to) : sampled(from, to));
}

/**
 * The strokes of a line: runs of positions in `times` that are joined. A day whose value is
 * missing ends a run. A run of one day has no length, so it needs a dot to be seen.
 */
export function lineRuns(times: readonly number[], values: Values, joins: Joins): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  times.forEach((t, i) => {
    const last = run[run.length - 1];
    if (isMissing(values[i])) {
      run = [];
    } else if (last !== undefined && joins(times[last] as number, t)) {
      run.push(i);
    } else {
      run = [i];
      runs.push(run);
    }
  });
  return runs;
}

/**
 * Positions of the days that need a dot of their own: neither the day before nor the day
 * after has a figure. In daily data that is nearly none, among sampled days it is each one.
 */
export function loneDays(times: readonly number[], values: Values): number[] {
  const known = new Set(times.filter((_, i) => !isMissing(values[i])));
  return times.flatMap((t, i) => (known.has(t) && !known.has(t - DAY_MS) && !known.has(t + DAY_MS) ? [i] : []));
}

/**
 * Positions of the days that carry a port's marker: every so many weeks, at least `minGap`
 * px apart, counted back from the last day so that the newest figure always has one. Among
 * sampled days it is the nearest day that has a figure.
 */
export function markerDays(times: readonly number[], values: Values, pxPerDay: number, minGap: number): number[] {
  const known = times.flatMap((_, i) => (isMissing(values[i]) ? [] : [i]));
  const first = times[known[0] ?? -1];
  const last = times[known[known.length - 1] ?? -1];
  if (first === undefined || last === undefined) return [];
  const step = Math.max(1, Math.ceil(minGap / (7 * pxPerDay))) * 7 * DAY_MS;
  const out = new Set<number>();
  for (let t = last; t >= first; t -= step) {
    const near = known.reduce((best, i) => (distance(times, i, t) < distance(times, best, t) ? i : best));
    if (distance(times, near, t) < step / 2) out.add(near);
  }
  return [...out].sort((a, b) => a - b);
}

const distance = (times: readonly number[], i: number, t: number) => Math.abs((times[i] as number) - t);

/** Position of the time nearest to `t`, or -1 when there is none. */
export function nearestDay(times: readonly number[], t: number): number {
  let best = -1;
  times.forEach((_, i) => {
    if (best < 0 || distance(times, i, t) < distance(times, best, t)) best = i;
  });
  return best;
}

// ── the count axis ──────────────────────────────────────────────────────────────

export interface CountScale {
  step: number;
  /** The upper end: a whole number of steps, above every figure. */
  top: number;
}

const COUNT_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500] as const;

/**
 * An axis for counts of ships, from 0. It takes the first step that needs `most` steps or
 * fewer, and never ends below 1 ship, so that an empty port does not look busy.
 */
export function countScale(values: Values, most = 4, steps: readonly number[] = COUNT_STEPS): CountScale {
  const top = Math.max(1, ...values.filter((v): v is number => !isMissing(v))) * 1.02;
  const step = steps.find((s) => top / s <= most) ?? (steps[steps.length - 1] as number);
  return { step, top: Math.ceil(top / step) * step };
}

// ── the time axis ───────────────────────────────────────────────────────────────

export interface AxisTick {
  t: number;
  label?: string;
  /** A second line under the label. */
  note?: string;
  /** Which part of the label stands at the tick. */
  align?: 'start' | 'middle' | 'end';
}

/** Up to this length a window shows its weeks, above it only months. */
const WEEKS_UP_TO_DAYS = 120;
/** Room for a month label at the ends of the axis, where the first and last day stand. */
const END_LABEL = 60;

function monthStarts(startMs: number, endMs: number): number[] {
  const start = new Date(startMs);
  const out: number[] = [];
  for (let month = start.getUTCMonth(); ; month += 1) {
    const t = Date.UTC(start.getUTCFullYear(), month, 1);
    if (t > endMs) return out;
    if (t >= startMs) out.push(t);
  }
}

const monthNumber = (t: number) => new Date(t).getUTCFullYear() * 12 + new Date(t).getUTCMonth();

interface MonthTickOptions {
  /** Months between two labels: the first that keeps them `minGap` px apart. */
  labelEvery?: readonly number[];
  minGap?: number;
  /** Months between two ticks without a label. Default: 1 where there is room, else 3. */
  minorEvery?: number;
}

/** Ticks for months and years: "Nov 2025", with short ticks for the months or quarters between. */
export function monthTicks(startMs: number, endMs: number, width: number, { labelEvery = [1, 2, 4, 12, 24], minGap = 80, minorEvery }: MonthTickOptions = {}): AxisTick[] {
  const pxPerMonth = (width / Math.max(1, (endMs - startMs) / DAY_MS)) * 30.44;
  const step = labelEvery.find((months) => months * pxPerMonth >= minGap) ?? (labelEvery[labelEvery.length - 1] as number);
  const minor = minorEvery ?? (pxPerMonth >= 20 ? 1 : 3);
  return monthStarts(startMs, endMs).flatMap((t): AxisTick[] => {
    const month = monthNumber(t);
    if (month % step === 0) return [{ t, label: formatTick(t, 'month'), align: 'middle' }];
    return month % minor === 0 ? [{ t }] : [];
  });
}

/** Ticks for a window of some weeks: every seventh day, and the first, the last and the months by name. */
export function dayTicks(startMs: number, endMs: number, width: number): AxisTick[] {
  const ticks = new Map<number, AxisTick>();
  for (let t = startMs; t <= endMs; t += 7 * DAY_MS) ticks.set(t, { t });
  const room = Math.max(END_LABEL, 0.08 * width);
  for (const t of monthStarts(startMs, endMs)) {
    const x = ((t - startMs) / Math.max(1, endMs - startMs)) * width;
    if (x >= room && x <= width - room) ticks.set(t, { t, label: formatTick(t, 'day'), align: 'middle' });
  }
  if (endMs > startMs) ticks.set(endMs, { t: endMs, label: formatTick(endMs, 'day'), align: 'end' });
  ticks.set(startMs, { t: startMs, label: formatTick(startMs, 'day'), align: 'start' });
  return [...ticks.values()].sort((a, b) => a.t - b.t);
}

export function timeTicks(startMs: number, endMs: number, width: number): AxisTick[] {
  return windowDays(startMs, endMs) <= WEEKS_UP_TO_DAYS ? dayTicks(startMs, endMs, width) : monthTicks(startMs, endMs, width);
}

// ── labels at the ends of the lines ─────────────────────────────────────────────

const LABEL_GAP = 16;

/**
 * Heights for the labels at the line ends, at least 16px apart and none below `floor`. From
 * top to bottom each one gives way downwards; `middle` moves a close pair apart both ways.
 */
export function spreadLabels(ys: readonly number[], floor: number, how: 'down' | 'middle' = 'down'): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => (ys[a] as number) - (ys[b] as number) || a - b);
  const placed = order.map((i) => ys[i] as number);
  const [upper, lower] = placed;
  if (how === 'middle' && placed.length === 2 && upper !== undefined && lower !== undefined && lower - upper < LABEL_GAP) {
    placed[0] = (upper + lower - LABEL_GAP) / 2;
    placed[1] = (upper + lower + LABEL_GAP) / 2;
  }
  for (let i = 1; i < placed.length; i += 1) placed[i] = Math.max(placed[i] as number, (placed[i - 1] as number) + LABEL_GAP);
  for (let i = placed.length - 1, limit = floor; i >= 0; i -= 1, limit = (placed[i + 1] as number) - LABEL_GAP) {
    placed[i] = Math.min(placed[i] as number, limit);
  }
  const out: number[] = [];
  order.forEach((i, rank) => {
    out[i] = placed[rank] as number;
  });
  return out;
}

/** Days of a series in order, without those whose date cannot be read. */
export function byDay<T extends { date: string }>(points: readonly T[]): (T & { t: number })[] {
  return points
    .flatMap((p) => {
      const t = parseIsoDate(p.date);
      return t === null ? [] : [{ ...p, t }];
    })
    .sort((a, b) => a.t - b.t);
}
