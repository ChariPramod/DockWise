import { describe, expect, it } from 'vitest';
import type { NormalLevels, StatusLevel } from '../../api/types';
import { statusSentence, whyNoNormal } from './statusWords';

const normal: NormalLevels = { waiting_median: 1.2, waiting_p75: 2, waiting_p90: 3.5, waiting_mean: 1.4, at_berth_mean: 4, window_days: 365 };
const said = (status: StatusLevel | null, waiting: number, levels: Partial<NormalLevels> = {}) =>
  statusSentence({ status, waiting, normal: { ...normal, ...levels } });

describe('statusSentence', () => {
  it('gives the level of the API with the percentile it stands for', () => {
    expect(said('normal', 1.5)).toBe('The queue is below the 75th percentile of the past 365 days, so the status is Normal.');
    expect(said('elevated', 2.4)).toBe('The queue is at or above the 75th percentile of the past 365 days, so the status is Elevated.');
    expect(said('high', 6)).toBe('The queue is at or above the 90th percentile of the past 365 days, so the status is High.');
  });

  it('does not say "below" for a small queue that is above its percentile', () => {
    expect(said('normal', 0.8, { waiting_p75: 0.4, waiting_p90: 0.9 })).toBe('Too few ships were waiting for a status above Normal.');
  });

  it('says that a port which hardly ever has a queue has no scale', () => {
    const levels = { waiting_median: 0, waiting_p75: 0, waiting_p90: 0 };
    expect(said('normal', 0, levels)).toBe(
      'The median, 75th and 90th percentile of the past 365 days are all 0.0, so there is no scale to draw. The status is Normal.',
    );
  });

  it('makes up no status', () => {
    expect(said(null, 9)).toBe('This port has no status.');
  });
});

describe('whyNoNormal', () => {
  it('gives the rule only where it applies', () => {
    expect(whyNoNormal(0.4)).toBe('Normal level under 0.5 ships');
    expect(whyNoNormal(0.5)).toBe('No figure for this port on the data date');
    expect(whyNoNormal(null)).toBe('No figure for this port on the data date');
  });
});
