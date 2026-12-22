import type { CSSProperties } from 'react';
import type { NormalLevels } from '../../api/types';
import { formatCount, isMissing, MISSING_REASON, STATUS, STATUS_LEVELS, type StatusLevel } from '../../lib/display';
import { cx } from '../../lib/misc';
import { Missing, Num } from '../Num';
import { StatusIcon } from '../StatusBadge';

const NO_LEVELS = 'no normal level for this port';

interface PercentileBarProps {
  waiting: number | null;
  normal: Pick<NormalLevels, 'waiting_median' | 'waiting_p75' | 'waiting_p90'>;
  /** `inline` is one row of a table: no words, and the 90th percentile always at three quarters. */
  size?: 'full' | 'inline';
}

/** From which share of the scale the count stands left of its pointer: the narrower the bar, the sooner. */
const LEFT_FROM = [
  [0.72, 'is-left'],
  [0.6, 'is-left-narrow'],
  [0.5, 'is-left-tight'],
] as const;

const percent = (value: number, end: number) => `${Math.min(100, Math.max(0, (value / end) * 100))}%`;

/**
 * One port's queue against its own past year. Every bar has its own scale, so lengths may
 * not be compared between ports. The zones show where the levels lie: the status itself
 * comes from the API, and a small port can stand in the last zone and still be Normal.
 */
export function PercentileBar({ waiting, normal, size = 'full' }: PercentileBarProps) {
  if (isMissing(waiting)) return <Missing reason={MISSING_REASON.waiting} inline={size === 'full'} />;

  const { waiting_median: median, waiting_p75: p75, waiting_p90: p90 } = normal;
  const known = !isMissing(median) && !isMissing(p75) && !isMissing(p90);
  const words = known
    ? `${formatCount(waiting)} waiting. Median ${formatCount(median)}, 75th percentile ${formatCount(p75)}, 90th percentile ${formatCount(p90)}.`
    : `${formatCount(waiting)} waiting. Not available: ${NO_LEVELS}.`;

  if (size === 'inline') {
    if (!known) return <Missing reason={NO_LEVELS} />;
    const end = (p90 * 4) / 3;
    const beyond = waiting > end;
    return (
      <div className="percentile-inline" role="img" aria-label={words}>
        <span className={cx('percentile-queue', beyond && 'is-beyond')} style={{ width: beyond ? '100%' : end > 0 ? percent(waiting, end) : 0 }} />
        {p90 > 0
          ? [median, p75, p90].map((value, i) => (
              <span key={i} className={`percentile-tick percentile-tick-${i + 1}`} style={{ left: percent(value, end) }} />
            ))
          : null}
      </div>
    );
  }

  const scaled = known && p90 > 0;
  const end = Math.max(scaled ? p90 * 1.25 : 0, waiting * 1.1, 1);
  const at = (value: number) => percent(value, end);
  const vars = { '--waiting-at': at(waiting) } as CSSProperties;

  return (
    <div className="percentile-bar">
      <div role="img" aria-label={words} className={cx('percentile-plot', scaled && 'has-levels')} style={vars}>
        <span className={cx('percentile-count', ...LEFT_FROM.filter(([share]) => waiting / end > share).map(([, name]) => name))}>
          <Num waiting value={waiting} /> <i>waiting</i>
        </span>
        <span className="percentile-pointer" />
        <span className="percentile-queue" />
        {scaled ? <Levels levels={[median, p75, p90]} at={at} /> : null}
      </div>
      {known ? null : <Missing reason={NO_LEVELS} inline />}
    </div>
  );
}

function Levels({ levels: [median, p75, p90], at }: { levels: [number, number, number]; at: (value: number) => string }) {
  const zones: Record<StatusLevel, { from: string; to: string }> = {
    normal: { from: '0%', to: at(p75) },
    elevated: { from: at(p75), to: at(p90) },
    high: { from: at(p90), to: '100%' },
  };
  const places = { '--median': at(median), '--p75': at(p75), '--p90': at(p90) } as CSSProperties;
  return (
    <span className="percentile-levels" style={places}>
      {STATUS_LEVELS.map((level) => (
        <span
          key={level}
          className={`percentile-zone percentile-zone-${level}`}
          style={{ left: zones[level].from, right: `calc(100% - ${zones[level].to})` }}
        >
          <StatusIcon shape={STATUS[level].shape} color={STATUS[level].color} size={10} />
        </span>
      ))}
      <span className="percentile-tick percentile-tick-1" />
      <span className="percentile-tick percentile-tick-2" />
      <span className="percentile-tick percentile-tick-3" />
      <span className="percentile-label percentile-label-1">
        Median <b>{formatCount(median)}</b>
      </span>
      <span className="percentile-label percentile-label-2">
        <span>
          75th <b>{formatCount(p75)}</b>
        </span>
      </span>
      <span className="percentile-label percentile-label-3">
        <span>
          90th<span className="percentile-word"> percentile</span> <b>{formatCount(p90)}</b>
        </span>
      </span>
    </span>
  );
}
