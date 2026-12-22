import type { ReactNode } from 'react';
import { useAnomalyPages } from '../../api/queries';
import type { Anomaly, PortSummary } from '../../api/types';
import { Band } from '../../components/Band';
import { FlaggedPeriod, hasThreshold } from '../../components/FlaggedPeriod';
import { Fold } from '../../components/Fold';
import { SectionHeading } from '../../components/Headings';
import { Num } from '../../components/Num';
import { RefreshBar } from '../../components/RefreshBar';
import { formatDate, statusMeta } from '../../lib/display';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';

/** A flag this long shows best that a port can be flagged and still have a normal status later. */
const LONG_FLAG_DAYS = 3;

const RULE =
  'A day is flagged when more ships wait than the port’s 95th percentile for the 365 days before it, and at least 2. Flagged days in a row make one period.';

/**
 * How the anomaly job ties an event to a flag (EVENT_BEFORE_DAYS and EVENT_AFTER_DAYS in
 * src/dockwise/models/anomaly.py): not only on the very same days.
 */
const EVENT_NOTE =
  'An event is listed beside a flag when it was on at that port during the flag, in the 7 days before it or in the 2 days after it. We do not say it was the cause.';

/** The newest period with a listed event, or else the newest one. */
export function eventExample(items: readonly Anomaly[]): Anomaly | undefined {
  const periods = items.filter(hasThreshold);
  return periods.find((a) => a.event) ?? periods[0];
}

/** The newest long period, over by the data date, at a port whose status on that date is normal. */
export function statusExample(items: readonly Anomaly[], ports: readonly PortSummary[]): { period: Anomaly; port: PortSummary } | undefined {
  for (const period of items) {
    if (!hasThreshold(period) || period.days < LONG_FLAG_DAYS) continue;
    const port = ports.find((p) => p.key === period.key);
    if (port?.status === 'normal' && typeof port.waiting === 'number' && period.end_date < port.date) return { period, port };
  }
  return undefined;
}

/** "September 30", or with its year when that is not the year of the data date. */
function dayIn(iso: string, year: string): string {
  const text = formatDate(iso, { long: true }) ?? iso;
  return iso.startsWith(year) ? text.replace(/, \d{4}$/, '') : text;
}

function StatusSentence({ period, port }: { period: Anomaly; port: PortSummary }) {
  const year = port.date.slice(0, 4);
  const sameMonth = period.date.slice(0, 7) === period.end_date.slice(0, 7) && period.end_date.startsWith(year);
  return (
    <>
      {port.port} was flagged from {dayIn(period.date, year)} to{' '}
      {sameMonth ? Number(period.end_date.slice(8, 10)) : dayIn(period.end_date, year)}, and its status on {dayIn(port.date, year)} is{' '}
      {statusMeta(port.status).label.toLowerCase()}, with <Num value={port.waiting} /> ships waiting.
    </>
  );
}

function Lesson({ title, text, example, loading }: { title: string; text?: ReactNode; example?: Anomaly; loading: boolean }) {
  return (
    <div className="flag-lesson">
      <h3>{title}</h3>
      {text ? <p className="flag-lesson-text">{text}</p> : null}
      {example ? (
        <div className="flag-example">
          <FlaggedPeriod period={example} />
        </div>
      ) : loading ? (
        <p className="flag-example flag-example-loading muted">Loading an example…</p>
      ) : null}
    </div>
  );
}

/** What a flag means, with two periods from the data. The filters of the list do not change them. */
export function FlagGuide({ ports, portsPending }: { ports: readonly PortSummary[]; portsPending: boolean }) {
  const phone = useMediaQuery(PHONE);
  const newest = useAnomalyPages({});
  const items = newest.data?.pages[0]?.items ?? [];
  const event = eventExample(items);
  const status = statusExample(items, ports);
  const note = `The tick on each bar is that port’s own threshold. ${EVENT_NOTE}`;

  const lessons = (
    <>
      <Lesson title="A flag looks back one year" text={phone ? undefined : RULE} example={event} loading={newest.isPending} />
      <Lesson
        title="A flag is not the port’s status"
        text={
          <>
            Status describes the data date only.
            {status ? (
              <>
                {' '}
                <StatusSentence {...status} />
              </>
            ) : null}
          </>
        }
        example={status?.period}
        loading={newest.isPending || (portsPending && items.length > 0)}
      />
    </>
  );

  if (phone) {
    return (
      <Band line className="flag-guide">
        <RefreshBar />
        <p className="flag-rule">{RULE}</p>
        <Fold label="How to read a flag">
          <div className="flag-guide-open">
            <p className="flag-rule">{note}</p>
            {lessons}
          </div>
        </Fold>
      </Band>
    );
  }
  return (
    <Band line className="flag-guide">
      <RefreshBar className="flag-guide-refresh" />
      <section className="split" aria-labelledby="flag-guide-title">
        <div className="split-side">
          <SectionHeading id="flag-guide-title">How to read a flag</SectionHeading>
          <p className="flag-guide-note">{note}</p>
        </div>
        <div className="split-main flag-lessons">{lessons}</div>
      </section>
    </Band>
  );
}
