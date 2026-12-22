/* eslint-disable jsx-a11y-x/no-redundant-roles, jsx-a11y-x/no-interactive-element-to-noninteractive-role --
   The styles turn the rows into blocks on a phone, and a table without its display loses its roles. */
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import type { CompareRow } from '../../api/types';
import { PercentileBar } from '../../components/charts/PercentileBar';
import { Icon } from '../../components/Icon';
import { DateText } from '../../components/Num';
import { StatusBadge } from '../../components/StatusBadge';
import {
  DAY_MS,
  formatCount,
  formatPercentChange,
  formatProbability,
  formatSigned,
  formatTick,
  isMissing,
  parseIsoDate,
} from '../../lib/display';
import { cx } from '../../lib/misc';
import { PortKey } from './PortKey';
import type { ComparedPort } from './selection';

const NO_FIGURE = 'No figure for this port on the data date';
/** Below this mean the API sends no percentage: it would say little. */
const SMALL_NORMAL = 0.5;
/** Below these counts of ships the API gives no status above Normal, whatever the percentiles say. */
const ELEVATED_FROM = 1;
const HIGH_FROM = 2;

interface Measure {
  name: string;
  note?: string;
  /** Ships waiting: italic, in the waiting colour. */
  waiting?: boolean;
  /** The figure as text, or null when the API sent none. */
  figure: (row: CompareRow) => string | null;
  /** Why there is no figure, in words that show on the page. */
  missing: string | ((row: CompareRow) => string);
}

/** "Oct 7": some days after the data date. */
function dayAfter(asOf: string, days: number): string | null {
  const t = parseIsoDate(asOf);
  return t === null ? null : formatTick(t + days * DAY_MS, 'day');
}

function measures(asOf: string, rows: readonly CompareRow[]): Measure[] {
  const recent = rows[0]?.recent_window_days ?? 7;
  const horizon = rows.find((row) => !isMissing(row.forecast_horizon_days))?.forecast_horizon_days ?? 7;
  const target = dayAfter(asOf, horizon);
  const arrival = dayAfter(asOf, 1);
  const noLevel = 'No normal level for this port';
  return [
    { name: 'Ships waiting', note: 'Daily average', waiting: true, figure: (row) => formatCount(row.waiting), missing: NO_FIGURE },
    { name: 'Ships at berth', note: 'Daily average', figure: (row) => formatCount(row.at_berth), missing: NO_FIGURE },
    {
      name: 'Change',
      note: `Last ${recent} days against the ${recent} before`,
      figure: (row) => formatSigned(row.change_vs_prior_7d),
      missing: 'Too few days with data to compare',
    },
    {
      name: 'Against normal',
      note: 'Against the mean of the past year',
      figure: (row) => formatPercentChange(row.vs_normal_pct),
      missing: ({ normal }) => (!isMissing(normal.waiting_mean) && normal.waiting_mean < SMALL_NORMAL ? 'Normal level under 0.5 ships' : NO_FIGURE),
    },
    { name: 'Median', note: 'Half the days were at or below this', figure: ({ normal }) => formatCount(normal.waiting_median), missing: noLevel },
    { name: '75th percentile', note: 'Elevated starts here', figure: ({ normal }) => formatCount(normal.waiting_p75), missing: noLevel },
    { name: '90th percentile', note: 'High starts here', figure: ({ normal }) => formatCount(normal.waiting_p90), missing: noLevel },
    {
      name: target ? `Forecast for ${target}` : 'Forecast',
      note: `Median, ${horizon} days after the data date`,
      waiting: true,
      figure: (row) => formatCount(row.forecast_7d_p50),
      missing: 'No forecast for this port',
    },
    {
      name: 'Chance of having to wait',
      note: `Cargo ship of typical size${arrival ? `, arriving on ${arrival}` : ''}`,
      figure: (row) => formatProbability(row.probability_of_waiting),
      missing: 'No estimate for this port',
    },
  ];
}

interface RowProps {
  name: string;
  note?: string;
  columns: readonly ComparedPort[];
  className?: string;
  cell: (row: CompareRow) => ReactNode;
}

function Row({ name, note, columns, className, cell }: RowProps) {
  return (
    <tr role="row" className={className}>
      <th role="rowheader" scope="row">
        <span className="side-by-side-name">{name}</span> {note ? <span className="side-by-side-note">{note}</span> : null}
      </th>
      {columns.map(({ key, slot, row }) => (
        <td role="cell" key={key}>
          <span className="side-by-side-port">
            <PortKey slot={slot} />
            {row.port}
          </span>
          {cell(row)}
        </td>
      ))}
    </tr>
  );
}

function Figure({ measure, row }: { measure: Measure; row: CompareRow }) {
  const text = measure.figure(row);
  if (text !== null) return <span className={cx('side-by-side-figure', measure.waiting && 'figure-waiting')}>{text}</span>;
  return (
    <>
      <span className="side-by-side-missing">
        <span className="dash" aria-hidden="true" />
        <span className="visually-hidden">Not available.</span>
      </span>
      <span className="side-by-side-reason">{typeof measure.missing === 'string' ? measure.missing : measure.missing(row)}</span>
    </>
  );
}

/** "See Houston", with the arrow held to the last word of a name that wraps. */
function PortLink({ port }: { port: CompareRow }) {
  const words = `See ${port.port}`.split(' ');
  const last = words.pop();
  return (
    <Link to={`/ports/${port.slug}`} className="arrow-link">
      <span>
        {words.join(' ')}{' '}
        <span className="side-by-side-last">
          {last}
          <Icon name="arrow-right" size={16} />
        </span>
      </span>
    </Link>
  );
}

interface SideBySideProps {
  asOf: string;
  columns: readonly ComparedPort[];
  windowDays: number;
}

/**
 * The figures of the chosen ports, one column for each. On a phone the rows become blocks
 * with one line for each port, so that the figures to compare stand under each other. The
 * roles are written out because `display: block` takes the table away from screen readers.
 */
export function SideBySide({ asOf, columns, windowDays }: SideBySideProps) {
  // Only then is "High starts here" not the whole rule.
  const quiet = columns.some(({ row: { normal } }) => (normal.waiting_p75 ?? ELEVATED_FROM) < ELEVATED_FROM || (normal.waiting_p90 ?? HIGH_FROM) < HIGH_FROM);
  return (
    <table role="table" className="side-by-side" style={{ '--ports': columns.length } as CSSProperties}>
      <caption className="visually-hidden">
        Figures for <DateText iso={asOf} />, one column for each port
      </caption>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">
            <span className="visually-hidden">Measure</span>
          </th>
          {columns.map(({ key, slot, row }) => (
            <th role="columnheader" scope="col" key={key}>
              <span className="side-by-side-head">
                <PortKey slot={slot} />
                {row.port}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        <Row
          className="side-by-side-bars"
          name={`Against its own past ${windowDays} days`}
          note="Each bar is drawn to that port’s own scale, so do not read one length against the other."
          columns={columns}
          cell={(row) => <PercentileBar waiting={row.waiting} normal={row.normal} />}
        />
        <Row name="Status" columns={columns} cell={(row) => <StatusBadge status={row.status} monitored={row.monitored} />} />
        {measures(
          asOf,
          columns.map(({ row }) => row),
        ).map((measure) => (
          <Row
            key={measure.name}
            name={measure.name}
            note={measure.note}
            columns={columns}
            cell={(row) => <Figure measure={measure} row={row} />}
          />
        ))}
      </tbody>
      <tfoot role="rowgroup">
        <tr role="row">
          <td role="cell" className="side-by-side-note">
            Means, medians and percentiles cover the {windowDays} days up to the data date.
            {quiet ? ` Elevated also needs at least ${ELEVATED_FROM} ship waiting, and High at least ${HIGH_FROM}.` : null}
          </td>
          {columns.map(({ key, row }) => (
            <td role="cell" key={key}>
              <PortLink port={row} />
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}
