/**
 * How figures look: status labels, colours and shapes, chart colours, and number and
 * date formatting. This is the only place those decisions live.
 *
 * Status levels always come from the API. Nothing here derives a status from numbers;
 * the descriptions only restate the rule the backend applies.
 *
 * Colours are the CSS variables of src/styles/tokens.css, so that marks and charts follow
 * dark mode and dark bands. They work wherever CSS does, SVG attributes included. They are
 * not hex values: for a tint use an opacity or color-mix(), never a suffix such as "33".
 *
 * The values behind them were checked in both modes on the page colour with a
 * colour-vision-deficiency validator (OKLab distance under simulated protanopia and
 * deuteranopia, all pairs; 8 is the target). Smallest distances, light and dark: status
 * 11.1 and 13.2, waiting and berth 12.0 and 13.7, the four ports 9.8 and 9.8, the three
 * AIS lines of the validation chart 10.0 and 9.9. The usual green/amber/red fails that
 * check, so "normal" is slate. Two marks are just under 3:1 on the light page, amber (2.7)
 * and port 2 (2.9), so they always come with a word or a marker shape. Colour is never
 * the only cue: every status also has its own shape and is always written out.
 *
 * Formatters return null for a missing value. Callers render null as an explicit
 * "not available" dash (see <Num>), never as 0.
 */

import type { StatusLevel } from '../api/types';

export type { StatusLevel };
export type StatusShape = 'circle' | 'triangle' | 'diamond' | 'ring';
export type StatusKey = StatusLevel | 'none' | 'unmonitored';

export interface StatusMeta {
  key: StatusKey;
  label: string;
  /** What the level means, in one sentence. */
  description: string;
  color: string;
  shape: StatusShape;
  /** Severity for sorting: high 2, elevated 1, normal 0, no status -1. */
  rank: number;
}

export const STATUS_LEVELS: readonly StatusLevel[] = ['normal', 'elevated', 'high'];

export const STATUS: Record<StatusKey, StatusMeta> = {
  normal: {
    key: 'normal',
    label: 'Normal',
    description: "Ships waiting are below this port's 75th percentile for the last 365 days (or under 1 ship).",
    color: 'var(--status-normal)',
    shape: 'circle',
    rank: 0,
  },
  elevated: {
    key: 'elevated',
    label: 'Elevated',
    description: "Ships waiting are at or above this port's 75th percentile for the last 365 days (and at least 1 ship).",
    color: 'var(--status-elevated)',
    shape: 'triangle',
    rank: 1,
  },
  high: {
    key: 'high',
    label: 'High',
    description: "Ships waiting are at or above this port's 90th percentile for the last 365 days (and at least 2 ships).",
    color: 'var(--status-high)',
    shape: 'diamond',
    rank: 2,
  },
  none: {
    key: 'none',
    label: 'No status',
    description: 'The API gave no status for this port on the data date.',
    color: 'var(--ink-2)',
    shape: 'ring',
    rank: -1,
  },
  unmonitored: {
    key: 'unmonitored',
    label: 'Not monitored',
    // No cause here: too few ships, no archive figures and a location outside US waters all
    // leave a port unmonitored, and the port's own note says which.
    description: 'No status, forecast or wait estimate is made for a port that is not monitored.',
    color: 'var(--ink-2)',
    shape: 'ring',
    rank: -1,
  },
};

export function isStatusLevel(value: unknown): value is StatusLevel {
  return value === 'normal' || value === 'elevated' || value === 'high';
}

/** Presentation for the status the API sent. Unknown or missing values never map to "normal". */
export function statusMeta(status: string | null | undefined, monitored = true): StatusMeta {
  if (!monitored) return STATUS.unmonitored;
  return isStatusLevel(status) ? STATUS[status] : STATUS.none;
}

// ── chart colours ───────────────────────────────────────────────────────────────

/**
 * The ports of the Compare page, in their fixed, validated order. Never cycled: four at
 * most. They stay clear of the status colours and of the waiting and berth colours, which
 * mean something else.
 */
export const CATEGORICAL = ['var(--port-1)', 'var(--port-2)', 'var(--port-3)', 'var(--port-4)'] as const;

/** Non-colour identity for categorical series (marker shapes), in slot order. */
export const CATEGORICAL_SHAPES = ['square', 'cross', 'star', 'wye'] as const;
export type SeriesShape = (typeof CATEGORICAL_SHAPES)[number];

/**
 * What is being counted. Magenta means waiting and teal means at berth, everywhere. The
 * validation chart sets the official count (ink) against ours for the same ships
 * (waiting); its two wider AIS counts take port colours that stay apart from both.
 */
export const SERIES = {
  waiting: 'var(--waiting)',
  atBerth: 'var(--berth)',
  forecast: 'var(--waiting)',
  /** The forecast interval: a tint of the waiting colour, stronger on dark. */
  interval: 'var(--interval)',
  bts: 'var(--chart-official)',
  aisContainer: 'var(--waiting)',
  aisLarge: CATEGORICAL[1],
  aisAll: CATEGORICAL[3],
} as const;

/** Chart chrome. Text uses ink tokens, never a series colour. */
export const INK = {
  primary: 'var(--ink)',
  secondary: 'var(--ink-2)',
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)',
  /** The upright line that follows the pointer. */
  pointer: 'var(--chart-pointer)',
  /** The outline that lifts a marker off its line. */
  surface: 'var(--page)',
  observed: 'var(--chart-observed)',
} as const;

// ── numbers ─────────────────────────────────────────────────────────────────────

/** Why a figure can be missing, for the "not available" tooltip. Mirrors the backend's rules. */
export const MISSING_REASON = {
  waiting: 'no figure for this port on the data date',
  change: 'needs sampled days in both 7-day windows',
  vsNormal: 'normal level under 0.5 ships',
} as const;

const MINUS = '−';

export function isMissing(value: unknown): value is null | undefined {
  return value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value));
}

function fixed(value: number, decimals: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

const isZeroText = (text: string) => Number(text.replace(/,/g, '')) === 0;

/** 1234.56 → "1,234.6"; negative values use a true minus sign; null stays null. */
export function formatNumber(value: number | null | undefined, decimals = 1): string | null {
  if (isMissing(value)) return null;
  const text = fixed(Math.abs(value), decimals);
  return value < 0 && !isZeroText(text) ? `${MINUS}${text}` : text;
}

/** Daily-average ship counts, one decimal: 9.8, 0.0. */
export function formatCount(value: number | null | undefined): string | null {
  return formatNumber(value, 1);
}

export function formatInteger(value: number | null | undefined): string | null {
  return formatNumber(value, 0);
}

/** A change, always signed: "+1.2", "−0.4", "0.0". */
export function formatSigned(value: number | null | undefined, decimals = 1): string | null {
  if (isMissing(value)) return null;
  const text = fixed(Math.abs(value), decimals);
  if (isZeroText(text)) return text;
  return `${value > 0 ? '+' : MINUS}${text}`;
}

/** A percentage difference: 221 → "+221%", −14 → "−14%". */
export function formatPercentChange(value: number | null | undefined): string | null {
  const signed = formatSigned(value, 0);
  return signed === null ? null : `${signed}%`;
}

/** A probability between 0 and 1: 0.42 → "42%". */
export function formatProbability(value: number | null | undefined): string | null {
  if (isMissing(value)) return null;
  return `${Math.round(value * 100)}%`;
}

/** A forecast skill (1 − error / baseline error) as a signed percent: 0.011 → "+1.1%", 0 → "0.0%". */
export function formatSkill(value: number | null | undefined): string | null {
  if (isMissing(value)) return null;
  return `${formatSigned(value * 100, 1)}%`;
}

/** "80% interval", from the coverage the API states for a forecast interval. */
export function intervalName(interval: { coverage_pct: number }): string {
  const pct = formatNumber(interval.coverage_pct, 0);
  return pct === null ? 'Interval' : `${pct}% interval`;
}

export function formatLength(value: number | null | undefined): string | null {
  if (isMissing(value)) return null;
  return `${Math.round(value).toLocaleString('en-US')} m`;
}

// ── dates ───────────────────────────────────────────────────────────────────────
// Data dates are calendar days. Parse and format them in UTC so that no browser time
// zone can shift "2025-03-18" to the 17th.

export const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** "2025-03-18" (or "2025-03-18 23:00:00") → UTC midnight in ms; null if unparseable. */
export function parseIsoDate(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const m = ISO_DATE.exec(iso);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(ms) ? null : ms;
}

export function toIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

const DATE_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
const DATE_LONG_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
const DATE_WEEKDAY_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});
const MONTH_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short' });
const SHORT_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });

/** "2025-03-18" → "Mar 18, 2025", "Tue, Mar 18, 2025" or, in a sentence, "March 18, 2025". */
export function formatDate(iso: string | null | undefined, opts: { weekday?: boolean; long?: boolean } = {}): string | null {
  const ms = parseIsoDate(iso);
  if (ms === null) return null;
  return (opts.long ? DATE_LONG_FMT : opts.weekday ? DATE_WEEKDAY_FMT : DATE_FMT).format(ms);
}

/** "Jul 3 to Sep 30, 2026", or "Oct 1, 2025 to Sep 30, 2026" across a new year. */
export function formatDateRange(start: string | null | undefined, end: string | null | undefined): string | null {
  const from = parseIsoDate(start);
  const to = parseIsoDate(end);
  if (from === null || to === null) return null;
  if (from === to) return DATE_FMT.format(to);
  const sameYear = new Date(from).getUTCFullYear() === new Date(to).getUTCFullYear();
  return `${(sameYear ? SHORT_FMT : DATE_FMT).format(from)} to ${DATE_FMT.format(to)}`;
}

/** Axis ticks: "Mar 2025" for month steps, "Mar 18" for shorter ones. */
export function formatTick(ms: number, step: 'day' | 'month'): string {
  return step === 'month' ? MONTH_FMT.format(ms) : SHORT_FMT.format(ms);
}

/** "2025-03-18 23:00:00" → "Mar 18, 2025, 23:00 UTC". */
export function formatHourUtc(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = formatDate(value);
  const time = /[T ](\d{2}):(\d{2})/.exec(value);
  if (!date) return null;
  return time ? `${date}, ${time[1]}:${time[2]} UTC` : date;
}

/** 636 → "636 days old"; 1 → "1 day old"; 0 → "from today". */
export function formatDaysOld(days: number | null | undefined): string | null {
  if (isMissing(days) || days <= 0) return null;
  return `${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'} old`;
}

/** "83 days ago", for a sentence. */
export function formatDaysAgo(days: number | null | undefined): string | null {
  return formatDaysOld(days)?.replace(/old$/, 'ago') ?? null;
}

/**
 * When figures were loaded, by the reader's own clock: "at 2:40 pm", and after a day
 * "on Dec 21 at 2:40 pm".
 */
export function formatClock(time: number, now = Date.now()): string {
  const date = new Date(time);
  const clock = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ').toLowerCase();
  if (now - time < 24 * 60 * 60_000) return `at ${clock}`;
  return `on ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} at ${clock}`;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Sentence-case a reason string from the API: "no forecast …" → "No forecast ….". */
export function sentence(text: string | null | undefined): string {
  if (!text) return '';
  const capped = capitalize(text.trim());
  return /[.!?]$/.test(capped) ? capped : `${capped}.`;
}

/** Comparator that keeps missing values last whatever the direction. */
export function compareNullable(a: number | string | null | undefined, b: number | string | null | undefined, dir: 1 | -1): number {
  const am = isMissing(a);
  const bm = isMissing(b);
  if (am && bm) return 0;
  if (am) return 1;
  if (bm) return -1;
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b) * dir;
  return ((a as number) - (b as number)) * dir;
}
