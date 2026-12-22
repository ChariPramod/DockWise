/** The status of a port in one sentence. The level itself always comes from the API. */
import type { PortSummary } from '../../api/types';
import { isMissing, statusMeta } from '../../lib/display';

const LEVEL = { normal: 'below the 75th', elevated: 'at or above the 75th', high: 'at or above the 90th' } as const;

/**
 * Why the status is what it is. Two cases need other words: a port that hardly ever has a
 * queue has no scale, and one with only a few ships stays Normal above its percentile.
 */
export function statusSentence({ status, waiting, normal }: Pick<PortSummary, 'status' | 'waiting' | 'normal'>): string {
  const { key, label } = statusMeta(status);
  if (key === 'none' || key === 'unmonitored') return 'This port has no status.';
  const { waiting_median: median, waiting_p75: p75, waiting_p90: p90, window_days: days } = normal;
  if (median === 0 && p75 === 0 && p90 === 0) {
    return `The median, 75th and 90th percentile of the past ${days} days are all 0.0, so there is no scale to draw. The status is ${label}.`;
  }
  // Both figures are rounded. With a ship or more and a tie, the queue was just below.
  const over = !isMissing(waiting) && !isMissing(p75) && (waiting > p75 || (waiting === p75 && waiting < 1));
  if (key === 'normal' && over) return 'Too few ships were waiting for a status above Normal.';
  return `The queue is ${LEVEL[key]} percentile of the past ${days} days, so the status is ${label}.`;
}

/** Below this mean the API gives no percentage. */
const LEAST_NORMAL = 0.5;

/** Why "Against normal" is missing. The API sends only the null. */
export function whyNoNormal(mean: number | null): string {
  return !isMissing(mean) && mean < LEAST_NORMAL ? 'Normal level under 0.5 ships' : 'No figure for this port on the data date';
}
