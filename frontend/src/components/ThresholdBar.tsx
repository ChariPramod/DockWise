import { cx } from '../lib/misc';

/** Where every threshold stands, as a share of the width. */
const THRESHOLD_AT = 40;

interface ThresholdBarProps {
  /** Ships waiting on the peak day of the flagged period: `observed` of an anomaly. */
  peak: number | null | undefined;
  /** The port's own limit on that day: `expected`. */
  threshold: number | null | undefined;
  className?: string;
}

/**
 * How far a flagged period went over its port's own limit. The limit is the tick, always at
 * the same place, so that a small port and a large one compare. From 2.5 times the limit
 * the bar is full. It is a picture: write both figures beside it.
 *
 * Only for the kind `queue_above_95th_percentile`; the other kinds have no threshold.
 */
export function ThresholdBar({ peak, threshold, className }: ThresholdBarProps) {
  const known = typeof peak === 'number' && typeof threshold === 'number' && Number.isFinite(peak) && threshold > 0;
  return (
    <span className={cx('threshold-bar', className)} aria-hidden="true">
      {known ? (
        <>
          <span className="threshold-peak" style={{ width: `${Math.max(0, Math.min(100, (peak / threshold) * THRESHOLD_AT))}%` }} />
          <span className="threshold-tick" style={{ left: `${THRESHOLD_AT}%` }} />
        </>
      ) : null}
    </span>
  );
}
