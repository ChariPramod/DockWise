import { describe, expect, it } from 'vitest';
import {
  CATEGORICAL,
  compareNullable,
  formatCount,
  formatDate,
  formatDaysAgo,
  formatDaysOld,
  formatHourUtc,
  formatHours,
  formatInteger,
  formatLength,
  formatNumber,
  formatPercentChange,
  formatProbability,
  formatSigned,
  formatTick,
  INK,
  isMissing,
  parseIsoDate,
  sentence,
  SERIES,
  statusMeta,
  STATUS_LEVELS,
  toIsoDate,
} from './display';

describe('colours', () => {
  it('are CSS variables, so that charts and marks follow dark mode', () => {
    const all = [...STATUS_LEVELS.map((s) => statusMeta(s).color), ...CATEGORICAL, ...Object.values(SERIES), ...Object.values(INK)];
    expect(all.filter((color) => !/^var\(--[\w-]+\)$/.test(color))).toEqual([]);
  });
});

describe('statusMeta', () => {
  it('labels each API status and gives it its own shape and colour', () => {
    const metas = STATUS_LEVELS.map((s) => statusMeta(s));
    expect(metas.map((m) => m.label)).toEqual(['Normal', 'Elevated', 'High']);
    expect(new Set(metas.map((m) => m.shape)).size).toBe(3);
    expect(new Set(metas.map((m) => m.color)).size).toBe(3);
    expect(metas.map((m) => m.rank)).toEqual([0, 1, 2]);
  });

  it('never turns a missing or unknown status into "normal"', () => {
    for (const value of [null, undefined, '', 'congested', 'NORMAL']) {
      const meta = statusMeta(value as string | null | undefined);
      expect(meta.key).toBe('none');
      expect(meta.label).toBe('No status');
      expect(meta.rank).toBeLessThan(0);
    }
  });

  it('shows unmonitored ports as not monitored whatever status the API sent', () => {
    expect(statusMeta('normal', false).key).toBe('unmonitored');
    expect(statusMeta('high', false).label).toBe('Not monitored');
  });

  it('never reuses a status colour for a chart series', () => {
    const status = [...STATUS_LEVELS.map((s) => statusMeta(s).color), statusMeta(null).color];
    for (const c of CATEGORICAL) expect(status).not.toContain(c);
  });
});

describe('missing values', () => {
  it('treats null, undefined, NaN and Infinity as missing, but not zero', () => {
    expect(isMissing(null)).toBe(true);
    expect(isMissing(undefined)).toBe(true);
    expect(isMissing(Number.NaN)).toBe(true);
    expect(isMissing(Number.POSITIVE_INFINITY)).toBe(true);
    expect(isMissing(0)).toBe(false);
  });

  it('formats a missing value as null so the caller shows a dash, never 0', () => {
    for (const fmt of [formatNumber, formatCount, formatInteger, formatSigned, formatPercentChange, formatProbability, formatHours, formatLength]) {
      expect(fmt(null)).toBeNull();
      expect(fmt(undefined)).toBeNull();
      expect(fmt(Number.NaN)).toBeNull();
    }
  });

  it('still formats a real zero', () => {
    expect(formatCount(0)).toBe('0.0');
    expect(formatInteger(0)).toBe('0');
    expect(formatSigned(0)).toBe('0.0');
    expect(formatProbability(0)).toBe('0%');
  });
});

describe('number formatting', () => {
  it('uses one decimal for ship counts, with thousands separators', () => {
    expect(formatCount(9.8)).toBe('9.8');
    expect(formatCount(9.84)).toBe('9.8');
    expect(formatCount(1234.56)).toBe('1,234.6');
  });

  it('writes negatives with a true minus sign and never shows −0.0', () => {
    expect(formatNumber(-0.4)).toBe('−0.4');
    expect(formatNumber(-0.04)).toBe('0.0');
    expect(formatSigned(-0.04)).toBe('0.0');
  });

  it('signs changes and percentages', () => {
    expect(formatSigned(1.25)).toBe('+1.3');
    expect(formatSigned(-2)).toBe('−2.0');
    expect(formatPercentChange(221)).toBe('+221%');
    expect(formatPercentChange(-14)).toBe('−14%');
    expect(formatPercentChange(0)).toBe('0%');
  });

  it('formats probabilities, hours and lengths', () => {
    expect(formatProbability(0.423)).toBe('42%');
    expect(formatHours(6.4)).toBe('6 h');
    expect(formatHours(60)).toBe('60 h (2.5 days)');
    expect(formatLength(299.6)).toBe('300 m');
  });
});

describe('dates', () => {
  it('parses calendar dates in UTC so no time zone shifts the day', () => {
    const ms = parseIsoDate('2025-03-18');
    expect(ms).toBe(Date.UTC(2025, 2, 18));
    expect(toIsoDate(ms as number)).toBe('2025-03-18');
    expect(parseIsoDate('2025-03-18 23:00:00')).toBe(Date.UTC(2025, 2, 18));
    expect(parseIsoDate('not a date')).toBeNull();
    expect(parseIsoDate(null)).toBeNull();
  });

  it('formats dates, ticks and hours', () => {
    expect(formatDate('2025-03-18')).toBe('Mar 18, 2025');
    expect(formatDate('2025-03-18', { weekday: true })).toBe('Tue, Mar 18, 2025');
    expect(formatDate('')).toBeNull();
    expect(formatTick(Date.UTC(2025, 2, 1), 'month')).toBe('Mar 2025');
    expect(formatTick(Date.UTC(2025, 2, 18), 'day')).toBe('Mar 18');
    expect(formatHourUtc('2025-03-18 23:00:00')).toBe('Mar 18, 2025, 23:00 UTC');
    expect(formatHourUtc(null)).toBeNull();
  });

  it('says how old the data is', () => {
    expect(formatDaysOld(636)).toBe('636 days old');
    expect(formatDaysOld(1)).toBe('1 day old');
    expect(formatDaysOld(0)).toBeNull();
    expect(formatDaysOld(null)).toBeNull();
    expect(formatDaysAgo(83)).toBe('83 days ago');
    expect(formatDaysAgo(1)).toBe('1 day ago');
    expect(formatDaysAgo(0)).toBeNull();
  });
});

describe('helpers', () => {
  it('sentence-cases API reasons', () => {
    expect(sentence('no forecast is published for this port')).toBe('No forecast is published for this port.');
    expect(sentence('Already done.')).toBe('Already done.');
    expect(sentence(null)).toBe('');
  });

  it('sorts missing values last in both directions', () => {
    const values = [3, null, 1, undefined, 2];
    expect([...values].sort((a, b) => compareNullable(a, b, 1))).toEqual([1, 2, 3, null, undefined]);
    expect([...values].sort((a, b) => compareNullable(a, b, -1))).toEqual([3, 2, 1, null, undefined]);
  });
});
