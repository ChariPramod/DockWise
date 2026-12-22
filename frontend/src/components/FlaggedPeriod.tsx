import type { ReactNode, Ref } from 'react';
import { Link } from 'react-router';
import type { Anomaly } from '../api/types';
import { formatTick, isMissing, parseIsoDate, sentence } from '../lib/display';
import { DateText, Missing, Num } from './Num';
import { ThresholdBar } from './ThresholdBar';

/** The one kind with a threshold. For any other, `expected` is a recent median and `observed` can be ships at berth. */
export function hasThreshold(period: Pick<Anomaly, 'kind'>): boolean {
  return period.kind === 'queue_above_95th_percentile';
}

/** "Sep 28": for a day in a sentence that names the year elsewhere. */
export function shortDay(iso: string): string {
  const ms = parseIsoDate(iso);
  return ms === null ? iso : formatTick(ms, 'day');
}

/** "Sep 28 to 29, 2026", "Aug 31 to Sep 1, 2026", "Dec 31, 2025 to Jan 2, 2026" or, for one day, "Sep 27, 2026". */
export function PeriodDates({ period }: { period: Pick<Anomaly, 'date' | 'end_date'> }) {
  const { date, end_date: end } = period;
  if (!end || end === date) return <DateText iso={date} />;
  const sameYear = date.slice(0, 4) === end.slice(0, 4);
  const sameMonth = date.slice(0, 7) === end.slice(0, 7);
  return (
    <>
      {sameYear ? <time dateTime={date}>{shortDay(date)}</time> : <DateText iso={date} />} to{' '}
      {sameMonth ? (
        <time dateTime={end}>
          {Number(end.slice(8, 10))}, {end.slice(0, 4)}
        </time>
      ) : (
        <DateText iso={end} />
      )}
    </>
  );
}

/** "1 day", "2 days". */
export function periodLength(days: number): string {
  return `${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'}`;
}

/** "2 days, peak on Sep 28", or only the length for one day and for a peak that is not recorded. */
export function periodNote(period: Pick<Anomaly, 'days' | 'peak_date'>): string {
  const length = periodLength(period.days);
  return period.days > 1 && period.peak_date ? `${length}, peak on ${shortDay(period.peak_date)}` : length;
}

interface FlaggedPeriodProps {
  period: Anomaly;
  /** What the first line says at the left: the port, or the dates on a page about one port. */
  lead?: 'port' | 'dates';
  /** Makes the whole block a link, with the lead as its words. */
  to?: string;
  linkRef?: Ref<HTMLAnchorElement>;
}

/** One flagged period, its parts under each other: beside a text, and in place of a table row on a phone. */
export function FlaggedPeriod({ period, lead = 'port', to, linkRef }: FlaggedPeriodProps) {
  const dates = <PeriodDates period={period} />;
  const title: ReactNode = lead === 'port' ? period.port : dates;
  return (
    <div className="flagged-period">
      <div className="flagged-line">
        <span className="flagged-lead">
          {to ? (
            <Link ref={linkRef} to={to} className="stretched-link">
              {title}
            </Link>
          ) : (
            title
          )}
        </span>
        <span className="flagged-aside">
          {lead === 'port' ? (
            <>
              {dates}
              <span className="visually-hidden">, {periodLength(period.days)}</span>
            </>
          ) : (
            periodLength(period.days)
          )}
        </span>
      </div>
      {hasThreshold(period) ? (
        <>
          <ThresholdBar peak={period.observed} threshold={period.expected} />
          <div className="flagged-line">
            <span className="flagged-note">
              {isMissing(period.observed) ? (
                <Missing inline reason="peak not recorded" />
              ) : (
                <>
                  <strong className="flagged-peak">
                    <Num value={period.observed} waiting />
                  </strong>{' '}
                  waiting at the peak{period.peak_date ? `, ${shortDay(period.peak_date)}` : ''}
                </>
              )}
            </span>
            <span className="flagged-threshold">
              {isMissing(period.expected) ? (
                <Missing inline reason="threshold not recorded" />
              ) : (
                <>
                  threshold <Num value={period.expected} />
                </>
              )}
            </span>
          </div>
        </>
      ) : (
        <p className="flagged-event">{sentence(period.explanation)}</p>
      )}
      {period.event ? (
        <p className="flagged-event">Coincides with {period.event}</p>
      ) : (
        <span className="visually-hidden">No listed event</span>
      )}
    </div>
  );
}
