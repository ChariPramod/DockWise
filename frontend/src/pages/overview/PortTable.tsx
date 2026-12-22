import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { PortSummary } from '../../api/types';
import { PercentileBar } from '../../components/charts/PercentileBar';
import { SectionHeading } from '../../components/Headings';
import { Icon } from '../../components/Icon';
import { lowNormal, missingNormal } from '../../components/maps/portWords';
import { DataDate, DateText, Num } from '../../components/Num';
import { StatusBadge } from '../../components/StatusBadge';
import { NoFigure } from '../../components/Term';
import { capitalize, formatPercentChange, formatSigned, isMissing, MISSING_REASON, sentence } from '../../lib/display';
import { NO_NORMAL } from '../../lib/reasons';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';
import { portCount } from './regions';
import { LONGEST_FIRST, orderWords, SORT_KEYS, SORTS, sortPorts, type Sort, type SortDir, type SortKey } from './sorting';

/** All eight columns need 1060px between the rulers. */
const WIDE = '(min-width: 1156px)';
const FIRST_ROWS = { list: 6, table: 12 } as const;

const noFigure = (reason: string) => <NoFigure text={sentence(reason)} />;
/** A dash in the last column has the port's own reason: a normal level that is too low, or no figure at all. */
const noNormal = (port: PortSummary) => (lowNormal(port) ? <NoFigure {...NO_NORMAL} /> : noFigure(MISSING_REASON.waiting));

const COLUMNS: readonly { key: SortKey | 'bar'; numeric?: boolean }[] = [
  { key: 'port' },
  { key: 'region' },
  { key: 'waiting', numeric: true },
  { key: 'bar' },
  { key: 'at_berth', numeric: true },
  { key: 'status' },
  { key: 'change_vs_prior_7d', numeric: true },
  { key: 'vs_normal_pct', numeric: true },
];

interface ListProps {
  rows: readonly PortSummary[];
  sort: Sort;
  onSort: (sort: Sort) => void;
}

function WideTable({ rows, sort, onSort, caption }: ListProps & { caption: ReactNode }) {
  const press = (key: SortKey) => onSort({ key, dir: sort.key === key ? (-sort.dir as SortDir) : SORTS[key].firstDir });
  return (
    <table className="data-table port-table">
      <caption className="visually-hidden">{caption}</caption>
      <thead>
        <tr>
          {COLUMNS.map(({ key, numeric }) => {
            if (key === 'bar') {
              return (
                <th key={key} scope="col" className="port-table-bar">
                  Against its own year <span className="port-table-90th">90th</span>
                </th>
              );
            }
            const active = sort.key === key;
            return (
              <th
                key={key}
                scope="col"
                aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
                className={numeric ? 'num-cell' : key === 'status' ? 'port-table-status' : undefined}
              >
                <button type="button" className="sort-button" onClick={() => press(key)}>
                  {SORTS[key].label}
                  <Icon name={(active ? sort.dir : SORTS[key].firstDir) === 1 ? 'chevron-up' : 'chevron-down'} size={13} />
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {rows.map((port) => (
          <tr key={port.slug}>
            <th scope="row">
              <Link className="stretched-link" to={`/ports/${port.slug}`}>
                {port.port}
              </Link>
              {port.locode ? <span className="port-locode">{port.locode}</span> : null}
            </th>
            <td className="port-table-region">{port.region}</td>
            <td className="num-cell port-table-waiting">
              {isMissing(port.waiting) ? noFigure(MISSING_REASON.waiting) : <Num waiting value={port.waiting} />}
            </td>
            <td className="port-table-bar">
              <PercentileBar waiting={port.waiting} normal={port.normal} size="inline" />
            </td>
            <td className="num-cell">{isMissing(port.at_berth) ? noFigure(MISSING_REASON.waiting) : <Num value={port.at_berth} />}</td>
            <td className="port-table-status">
              <StatusBadge status={port.status} monitored={port.monitored} />
            </td>
            <td className="num-cell">
              {isMissing(port.change_vs_prior_7d) ? (
                noFigure(`the change ${MISSING_REASON.change}`)
              ) : (
                <Num value={port.change_vs_prior_7d} format={formatSigned} />
              )}
            </td>
            <td className="num-cell">
              {isMissing(port.vs_normal_pct) ? noNormal(port) : <Num value={port.vs_normal_pct} format={formatPercentChange} />}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Fact({ label, children, why }: { label: string; children: ReactNode; /** Under the dash, when the figure is missing. */ why?: string | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {children}
        {why ? <span className="port-row-why">{why}</span> : null}
      </dd>
    </div>
  );
}

function StackedRow({ port }: { port: PortSummary }) {
  return (
    <li className="port-row">
      <div className="port-row-head">
        <div>
          <h3>
            <Link className="stretched-link" to={`/ports/${port.slug}`}>
              {port.port}
            </Link>
            {port.locode ? <span className="port-locode">{port.locode}</span> : null}
          </h3>
          <StatusBadge status={port.status} monitored={port.monitored} size="sm" />
        </div>
        <p>
          <Num waiting value={port.waiting} missing={MISSING_REASON.waiting} /> <span>ships waiting</span>
        </p>
      </div>
      <PercentileBar waiting={port.waiting} normal={port.normal} size="inline" />
      <dl>
        <Fact label="At berth" why={isMissing(port.at_berth) ? capitalize(MISSING_REASON.waiting) : null}>
          <Num value={port.at_berth} />
        </Fact>
        <Fact label="Change, 7 days" why={isMissing(port.change_vs_prior_7d) ? capitalize(MISSING_REASON.change) : null}>
          <Num value={port.change_vs_prior_7d} format={formatSigned} />
        </Fact>
        <Fact label="Against normal" why={isMissing(port.vs_normal_pct) ? missingNormal(port) : null}>
          <Num value={port.vs_normal_pct} format={formatPercentChange} />
        </Fact>
      </dl>
    </li>
  );
}

function SortBy({ sort, onSort }: Pick<ListProps, 'sort' | 'onSort'>) {
  return (
    <label className="field port-sort">
      <span className="field-label">Sort by</span>
      <select
        value={`${sort.key} ${sort.dir}`}
        onChange={(event) => {
          const [key, dir] = event.target.value.split(' ') as [SortKey, string];
          onSort({ key, dir: dir === '1' ? 1 : -1 });
        }}
      >
        {SORT_KEYS.flatMap((key) =>
          [SORTS[key].firstDir, -SORTS[key].firstDir as SortDir].map((dir) => (
            <option key={`${key} ${dir}`} value={`${key} ${dir}`}>
              {SORTS[key].label}, {orderWords({ key, dir })}
            </option>
          )),
        )}
      </select>
    </label>
  );
}

interface PortTableProps {
  id: string;
  /** The ports of the region that is picked, or all. */
  ports: readonly PortSummary[];
  region: string;
  date: string;
  sort: Sort;
  onSort: (sort: Sort) => void;
}

/** The figures of the map as a table, and on a narrow page as a list of rows. */
export function PortTable({ id, ports, region, date, sort, onSort }: PortTableProps) {
  const wide = useMediaQuery(WIDE);
  const phone = useMediaQuery(PHONE);
  const [all, setAll] = useState(false);
  const section = useRef<HTMLElement>(null);
  const sorted = useMemo(() => sortPorts(ports, sort.key, sort.dir), [ports, sort]);
  const first = phone ? FIRST_ROWS.list : FIRST_ROWS.table;
  const more = sorted.length > first;
  const rows = all ? sorted : sorted.slice(0, first);

  const longest = sort.key === LONGEST_FIRST.key && sort.dir === LONGEST_FIRST.dir;
  const title = `${region ? `${region} ports` : longest ? 'Ports' : 'Monitored ports'}${longest ? ' with the longest queues' : ''}`;
  const byName = sort.key === 'port' || sort.key === 'region';
  const which =
    all || !more
      ? `All ${portCount(ports.length)}`
      : sort.dir === -1 && !byName
        ? `Top ${first} by ${SORTS[sort.key].by}`
        : `First ${first} by ${SORTS[sort.key].by}, ${orderWords(sort)}`;

  const toggle = () => {
    setAll(!all);
    // The end of a long list goes away under the reader's feet: back to its start.
    if (all) section.current?.scrollIntoView?.({ block: 'start' });
  };

  return (
    <section className="port-list" id={id} aria-labelledby={`${id}-title`} tabIndex={-1} ref={section}>
      <div className="port-list-head">
        <SectionHeading id={`${id}-title`} size={phone ? 'h2' : 'h3'}>
          {title}
        </SectionHeading>
        <DataDate date={date} />
      </div>
      {wide ? null : <SortBy sort={sort} onSort={onSort} />}
      {wide ? (
        <WideTable
          rows={rows}
          sort={sort}
          onSort={onSort}
          caption={
            <>
              {which} on <DateText iso={date} />, {SORTS[sort.key].label}, {orderWords(sort)}. Ship counts are daily averages.
            </>
          }
        />
      ) : (
        <ol className="port-rows" aria-label={title}>
          {rows.map((port) => (
            <StackedRow key={port.slug} port={port} />
          ))}
        </ol>
      )}
      <div className="port-list-foot">
        <div className="port-list-more">
          {more ? (
            <button type="button" className="button button-outline button-lg" onClick={toggle}>
              {all ? `Show the first ${first}` : `Show all ${portCount(ports.length)}`}
            </button>
          ) : null}
          <p role="status">{which}</p>
        </div>
        <p className="port-list-note">
          Ship counts are daily averages. The bar shows ships waiting against the port’s own past 365 days: short ticks at the median and
          75th percentile, a full line at the 90th.
        </p>
      </div>
    </section>
  );
}
