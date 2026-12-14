import { Link } from 'react-router';
import type { Anomaly } from '../api/types';
import { formatCount, formatScore } from '../lib/display';
import { humanize } from './KeyValue';
import { DateText, Num } from './Num';

interface AnomalyListProps {
  items: Anomaly[];
  /** Show the port name (the national list) or not (a port's own page). */
  showPort?: boolean;
  /** Registry key → slug, for links; falls back to the key, which the API also accepts. */
  slugFor?: (key: string) => string | undefined;
}

/** Flagged port-days, newest first as the API orders them. */
export function AnomalyList({ items, showPort = true, slugFor }: AnomalyListProps) {
  return (
    <ol className="anomaly-list">
      {items.map((a) => {
        const slug = slugFor?.(a.key) ?? a.key;
        return (
          <li key={`${a.key}-${a.date}-${a.kind}`} className="anomaly">
            <p className="anomaly-head">
              <DateText iso={a.date} />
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
                <dt>Observed</dt>
                <dd>
                  <Num value={a.observed} format={formatCount} />
                </dd>
              </div>
              <div>
                <dt>Expected</dt>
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
