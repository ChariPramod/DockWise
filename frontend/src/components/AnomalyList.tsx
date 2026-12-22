import { Link } from 'react-router';
import type { Anomaly } from '../api/types';
import { formatCount, formatScore } from '../lib/display';
import { humanize } from './KeyValue';
import { DateText, Missing, Num } from './Num';

interface AnomalyListProps {
  items: Anomaly[];
  /** Show the port name (the national list) or not (a port's own page). */
  showPort?: boolean;
  /** Registry key → slug, for links; falls back to the key, which the API also accepts. */
  slugFor?: (key: string) => string | undefined;
}

/**
 * What a period's `observed` and `expected` stand for, by the kinds the anomaly job writes
 * (src/dockwise/models/anomaly.py). Both describe the peak day.
 */
const MEASURES: Record<string, { observed: string; expected: string }> = {
  queue_above_95th_percentile: { observed: 'Ships waiting', expected: 'Threshold (95th percentile of the previous 365 days)' },
  queue_surge: { observed: 'Ships waiting', expected: 'Recent median' },
  sustained_build_up: { observed: 'Ships waiting', expected: 'Recent median' },
  berth_activity_drop: { observed: 'Ships at berth', expected: 'Recent median at berth' },
  berth_activity_decline: { observed: 'Ships at berth', expected: 'Median at berth over the previous 8 weeks' },
};
const OTHER_KIND = { observed: 'Observed', expected: 'Expected' };

/** A flagged period's first to last day, or its one day. */
export function PeriodDates({ start, end }: { start: string; end: string | null | undefined }) {
  if (!end || end === start) return <DateText iso={start} />;
  return (
    <>
      <DateText iso={start} /> to <DateText iso={end} />
    </>
  );
}

/** Flagged periods (runs of flagged days), newest first by start date as the API orders them. */
export function AnomalyList({ items, showPort = true, slugFor }: AnomalyListProps) {
  return (
    <ol className="anomaly-list">
      {items.map((a) => {
        const slug = slugFor?.(a.key) ?? a.key;
        const measure = MEASURES[a.kind] ?? OTHER_KIND;
        return (
          <li key={`${a.key}-${a.date}-${a.kind}`} className="anomaly">
            <p className="anomaly-head">
              <PeriodDates start={a.date} end={a.end_date} />
              {a.days > 1 ? ` (${a.days} days)` : null}
              {showPort ? (
                <>
                  {' · '}
                  <Link to={`/ports/${encodeURIComponent(slug)}`}>{a.port}</Link>
                </>
              ) : null}
              {' · '}
              <strong>{humanize(a.kind)}</strong>
            </p>
            <p>{a.explanation}</p>
            <dl className="inline-facts">
              <div>
                <dt>Peak day</dt>
                <dd>
                  {a.peak_date ? <DateText iso={a.peak_date} /> : <Missing reason="the peak day is not recorded for this period" />}
                </dd>
              </div>
              <div>
                <dt>{measure.observed} on the peak day</dt>
                <dd>
                  <Num value={a.observed} format={formatCount} />
                </dd>
              </div>
              <div>
                <dt>{measure.expected}</dt>
                <dd>
                  <Num value={a.expected} format={formatCount} />
                </dd>
              </div>
              <div>
                <dt>Score</dt>
                <dd>
                  <Num value={a.score} format={formatScore} />
                </dd>
              </div>
            </dl>
            {a.event ? <p className="anomaly-event">Coincides with: {a.event}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
