/**
 * How the list of flagged periods is cut into months, and how many rows of each are shown.
 * The API sends the periods newest first by their first day, a page at a time, so a month is
 * complete once a period of an older month has arrived, or once there is nothing left to ask.
 */

import type { Anomaly } from '../../api/types';
import { formatDate } from '../../lib/display';

/** Rows a press on "Show more" brings, and the most a month opens with. */
const STEP = 10;
/** Rows the list opens with: 10 of the newest month and 4 of the next. */
const FIRST = 14;

export interface Month {
  /** "2026-09" */
  key: string;
  items: Anomaly[];
  /** Every period that began in this month has been loaded. */
  complete: boolean;
}

/** Rows shown, by month. A month that is not in it is not on the page yet. */
export type Shown = Readonly<Record<string, number>>;

export function groupByMonth(items: readonly Anomaly[], allLoaded: boolean): Month[] {
  const months: Month[] = [];
  for (const item of items) {
    const key = item.date.slice(0, 7);
    const last = months.at(-1);
    if (last?.key === key) last.items.push(item);
    else months.push({ key, items: [item], complete: true });
  }
  const last = months.at(-1);
  if (last) last.complete = allLoaded;
  return months;
}

export function rowsShown(months: readonly Month[], shown: Shown): number {
  return months.reduce((sum, m) => sum + Math.min(shown[m.key] ?? 0, m.items.length), 0);
}

/** Adds up to `budget` rows from the months that are not shown yet. */
function addMonths(months: readonly Month[], shown: Shown, budget: number): { shown: Shown; short: boolean } {
  const next: Record<string, number> = { ...shown };
  let left = budget;
  for (const m of months) {
    if (next[m.key] !== undefined) continue;
    if (left <= 0) break;
    const take = Math.min(STEP, left);
    next[m.key] = take;
    left -= Math.min(take, m.items.length);
    if (m.items.length < take && !m.complete) return { shown: next, short: true };
  }
  return { shown: next, short: left > 0 };
}

export function firstRows(months: readonly Month[]): Shown {
  return addMonths(months, {}, FIRST).shown;
}

/** The last month on the page. "Show more" opens what is left of it, so it has no button of its own. */
export function lastShown(months: readonly Month[], shown: Shown): Month | undefined {
  return months.filter((m) => shown[m.key] !== undefined).at(-1);
}

/** Whether "Show more" has anything to bring, loaded or not. */
export function hasMore(months: readonly Month[], shown: Shown, allLoaded: boolean): boolean {
  if (!allLoaded) return true;
  const last = lastShown(months, shown);
  return months.at(-1) !== last || (last !== undefined && last.items.length > (shown[last.key] ?? 0));
}

/**
 * "Show more": first what is left of the last month shown, then the next month, 10 rows of
 * it. Where months are short, as at one port, as many months as make 10 rows. `short` says
 * that this needs periods that are not loaded yet.
 */
export function showMore(months: readonly Month[], shown: Shown): { shown: Shown; short: boolean } {
  const last = lastShown(months, shown);
  if (!last) return addMonths(months, shown, STEP);
  const added = last.items.length - Math.min(shown[last.key] ?? 0, last.items.length);
  const opened = { ...shown, [last.key]: Math.max(last.items.length, shown[last.key] ?? 0) };
  if (!last.complete) return { shown: opened, short: true };
  return addMonths(months, opened, STEP - added);
}

/** The first row that `next` shows and `shown` does not. */
export function firstNewRow(months: readonly Month[], shown: Shown, next: Shown): Anomaly | undefined {
  for (const m of months) {
    const before = Math.min(shown[m.key] ?? 0, m.items.length);
    if (Math.min(next[m.key] ?? 0, m.items.length) > before) return m.items[before];
  }
  return undefined;
}

/** "September 2026" or, without the year, "September". */
export function monthName(key: string, withYear = true): string {
  const [month = key, year = ''] = (formatDate(`${key}-01`, { long: true }) ?? key).split(' 1, ');
  return withYear ? `${month} ${year}` : month;
}

/** What stands beside the name of a month: how many periods it has, as far as that is known. */
export function monthNote(month: Month, shownRows: number): string {
  const n = month.items.length;
  const visible = Math.min(shownRows, n);
  const count = n === 1 ? '1 period' : `${n.toLocaleString('en-US')} periods`;
  const parts: string[] = [];
  if (!month.complete) parts.push(`The newest ${visible} shown.`);
  else if (visible < n) parts.push(`${count}, the newest ${visible} shown.`);
  else parts.push(`${count}.`);
  if (month.complete) {
    const events = month.items.filter((a) => a.event).length;
    if (events > 0) parts.push(`${events} ${events === 1 ? 'coincides' : 'coincide'} with a listed event.`);
  }
  const end = month.items[0]?.end_date.slice(0, 7);
  if (end && end > month.key) parts.push(`The first one ran into ${monthName(end, false)}.`);
  return parts.join(' ');
}
