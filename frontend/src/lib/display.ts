/**
 * How figures look: status labels, colours and shapes, chart colours, and number and
 * date formatting. This is the only place those decisions live.
 *
 * Status levels always come from the API. Nothing here derives a status from numbers;
 * the descriptions only restate the rule the backend applies.
 *
 * Colours were checked with a colour-vision-deficiency validator (OKLab distance under
 * simulated protanopia and deuteranopia, all pairs): the three status colours are at
 * least 19 apart (8 is the target). The usual green/amber/red fails that check
 * (red↔green 4.0 under deuteranopia), so "normal" is blue. Colour is never the only
 * cue: every status also has its own shape and is always written out.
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
    color: '#1757ac',
    shape: 'circle',
    rank: 0,
  },
  elevated: {
    key: 'elevated',
    label: 'Elevated',
    description: "Ships waiting are at or above this port's 75th percentile for the last 365 days (and at least 1 ship).",
    color: '#f2a600',
    shape: 'triangle',
    rank: 1,
  },
  high: {
    key: 'high',
    label: 'High',
    description: "Ships waiting are at or above this port's 90th percentile for the last 365 days (and at least 2 ships).",
    color: '#dc3c3d',
    shape: 'diamond',
    rank: 2,
  },
  none: {
    key: 'none',
    label: 'No status',
    description: 'The API gave no status for this port on the data date.',
    color: '#6b6b6b',
    shape: 'ring',
    rank: -1,
  },
  unmonitored: {
    key: 'unmonitored',
    label: 'Not monitored',
    // No cause here: too few ships, no archive figures and a location outside US waters all
    // leave a port unmonitored, and the port's own note says which.
    description: 'No status, forecast or wait estimate is made for a port that is not monitored.',
    color: '#6b6b6b',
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
 * Categorical slots in their fixed, validated order (adjacent-pair CVD ΔE ≥ 12.6, normal
 * vision ≥ 28). Never cycled: four at most. Slot 4 is violet rather than the reference
 * yellow because that yellow is the "elevated" status colour, and status colours are
 * never reused for a series.
 */
export const CATEGORICAL = ['#257de0', '#f47230', '#00b894', '#6a4ce2'] as const;

/** Non-colour identity for categorical series (marker shapes), in slot order. */
export const CATEGORICAL_SHAPES = ['square', 'cross', 'star', 'wye'] as const;
export type SeriesShape = (typeof CATEGORICAL_SHAPES)[number];

export const SERIES = {
  waiting: CATEGORICAL[0],
  atBerth: CATEGORICAL[1],
  forecast: CATEGORICAL[0],
  bts: CATEGORICAL[0],
  aisLarge: CATEGORICAL[1],
  aisAll: CATEGORICAL[2],
  aisContainer: CATEGORICAL[3],
} as const;

/** Chart chrome. Text uses ink tokens, never a series colour. */
export const INK = {
  primary: '#191919',
  secondary: '#5c5c5c',
  grid: '#e7e7e7',
  axis: '#c2c2c2',
  surface: '#ffffff',
  observed: '#191919',
} as const;

// ── numbers ─────────────────────────────────────────────────────────────────────

/** Why a figure can be missing, for the "not available" tooltip. Mirrors the backend's rules. */
export const MISSING_REASON = {
  waiting: 'no figure for this port on the data date',
  change: 'needs sampled days in both 7-day windows',
  vsNormal: "shown only when the port's normal level is 0.5 ships or more",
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

/** Hours, with days alongside from two days up: "6 h", "60 h (2.5 days)". */
export function formatHours(value: number | null | undefined): string | null {
  if (isMissing(value)) return null;
  const hours = Math.round(value);
  if (Math.abs(hours) >= 48) return `${hours.toLocaleString('en-US')} h (${fixed(value / 24, 1)} days)`;
  return `${hours} h`;
}

export function formatLength(value: number | null | undefined): string | null {
  if (isMissing(value)) return null;
  return `${Math.round(value).toLocaleString('en-US')} m`;
}

export function formatScore(value: number | null | undefined): string | null {
  return formatNumber(value, 1);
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
const DATE_WEEKDAY_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});
const MONTH_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short' });
const SHORT_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });

/** "2025-03-18" → "Mar 18, 2025" (or "Tue, Mar 18, 2025"). */
export function formatDate(iso: string | null | undefined, opts: { weekday?: boolean } = {}): string | null {
  const ms = parseIsoDate(iso);
  if (ms === null) return null;
  return (opts.weekday ? DATE_WEEKDAY_FMT : DATE_FMT).format(ms);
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
  if (isMissing(days)) return null;
  if (days <= 0) return 'from today';
  return `${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'} old`;
}

/** Sentence-case a reason string from the API: "no forecast …" → "No forecast ….". */
export function sentence(text: string | null | undefined): string {
  if (!text) return '';
  const trimmed = text.trim();
  const capped = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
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
