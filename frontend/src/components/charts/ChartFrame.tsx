import { useId, type ReactNode } from 'react';
import { SectionHeading } from '../Headings';
import { DataDate } from '../Num';
import { Loading } from '../States';
import { DataTableDisclosure } from './common';

export interface ChartFrameProps {
  /** What the chart shows and for which window: "Houston queue, past 90 days". */
  title: string;
  /** Rank of the title in the outline of the page. */
  level?: 2 | 3 | 4;
  /** Data date of the figures. Leave it out while it is not known. */
  date?: string | null;
  dateLabel?: string;
  /** At the right of the title, and under it on a phone: one or two <SegmentedControl size="sm">. */
  control?: ReactNode;
  /** A <ChartLegend>. */
  legend?: ReactNode;
  /** One or two sentences under the chart. */
  note?: ReactNode;
  /** The same figures as a <ChartTable>, behind "Show the figures as a table". */
  table?: ReactNode;
  /** The figures of an earlier choice are still on screen while new ones load. */
  busy?: boolean;
  /** The chart, or the state that takes its place: <ChartLoading>, <ErrorState>, <EmptyState>. */
  children: ReactNode;
}

/**
 * What stands around every chart: title, data date and control, legend, the chart, a note
 * and the way to its figures. The parts without content take no room.
 */
export function ChartFrame({ title, level = 3, date, dateLabel, control, legend, note, table, busy = false, children }: ChartFrameProps) {
  const headingId = useId();
  return (
    <figure className="chart" aria-labelledby={headingId} aria-busy={busy || undefined}>
      <div className="chart-head">
        <div className="chart-heading">
          <SectionHeading id={headingId} level={level} size="lead">
            {title}
          </SectionHeading>
          {date === undefined ? null : <DataDate date={date} label={dateLabel} />}
        </div>
        {control ? <div className="chart-control">{control}</div> : null}
      </div>
      {legend}
      <div className="chart-body">{children}</div>
      {note ? <p className="chart-note">{note}</p> : null}
      {table ? <DataTableDisclosure>{table}</DataTableDisclosure> : null}
    </figure>
  );
}

/** The words that hold a chart's place while its first figures load. */
export function ChartLoading({ label }: { label: string }) {
  return <Loading label={label} className="chart-wait" />;
}

interface ChartTableProps {
  /** Names the table and the box it scrolls in. */
  label: string;
  /** Under the table: what the figures are, and how many rows there are. */
  note?: ReactNode;
  /** As wide as the chart, for more than three columns. */
  wide?: boolean;
  /** <thead> and <tbody>, the newest day first. */
  children: ReactNode;
}

/** The figures of a chart: every row, in a box that shows about seven and scrolls. */
export function ChartTable({ label, note, wide = false, children }: ChartTableProps) {
  return (
    <div className={wide ? undefined : 'chart-table-narrow'}>
      <div className="table-scroll chart-table" role="region" aria-label={label} tabIndex={0}>
        <table className="data-table compact sticky-first" aria-label={label}>
          {children}
        </table>
      </div>
      {note ? <p className="chart-table-note">{note}</p> : null}
    </div>
  );
}
