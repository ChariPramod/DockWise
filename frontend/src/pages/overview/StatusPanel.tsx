import type { UseQueryResult } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Link } from 'react-router';
import type { PortSummary, PortsResponse } from '../../api/types';
import { PercentileBar } from '../../components/charts/PercentileBar';
import { SectionHeading } from '../../components/Headings';
import { Icon } from '../../components/Icon';
import { DataDate, Num } from '../../components/Num';
import { EmptyState, ErrorState, Loading } from '../../components/States';
import { StatusBadge, StatusIcon } from '../../components/StatusBadge';
import { formatPercentChange, MISSING_REASON, statusMeta, type StatusKey } from '../../lib/display';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';
import { sortPorts } from './sorting';

const ORDER: readonly StatusKey[] = ['high', 'elevated', 'normal', 'none'];
/** More ports with status High than this are in the table, sorted by status. */
const MOST_CELLS = 4;

function Counts({ ports }: { ports: readonly PortSummary[] }) {
  const counts = new Map<StatusKey, number>();
  for (const port of ports) {
    const { key } = statusMeta(port.status, port.monitored);
    const shown = key === 'unmonitored' ? 'none' : key;
    counts.set(shown, (counts.get(shown) ?? 0) + 1);
  }
  // A level that no port has is a real zero. "No status" is only there when it is needed.
  const shown = ORDER.filter((key) => key !== 'none' || counts.has(key));
  return (
    <>
      <div className="status-counts">
        <ul aria-label="Ports by status">
          {shown.map((key) => {
            const { shape, color, label } = statusMeta(key);
            return (
              <li key={key}>
                <StatusIcon shape={shape} color={color} />
                <span className="status-count">{counts.get(key) ?? 0}</span> {label}
              </li>
            );
          })}
        </ul>
        <p>
          of {ports.length} monitored {ports.length === 1 ? 'port' : 'ports'}
        </p>
      </div>
      <div className="status-strip" aria-hidden="true">
        {shown.map((key) => (counts.get(key) ? <span key={key} style={{ flexGrow: counts.get(key), background: statusMeta(key).color }} /> : null))}
      </div>
    </>
  );
}

const againstNormal = (port: PortSummary) => {
  const change = formatPercentChange(port.vs_normal_pct);
  return change === null ? undefined : `${change} against normal`;
};

function HighPort({ port }: { port: PortSummary }) {
  return (
    <li className="high-port">
      <div>
        <h3>
          <Link className="arrow-link arrow-link-lg" to={`/ports/${port.slug}`}>
            {port.port}
            <Icon name="arrow-right" size={18} />
          </Link>
        </h3>
        <StatusBadge status={port.status} monitored={port.monitored} note={againstNormal(port)} />
      </div>
      <PercentileBar waiting={port.waiting} normal={port.normal} />
    </li>
  );
}

/** On a phone: one row to press, without the bar. */
function HighPortRow({ port }: { port: PortSummary }) {
  return (
    <li className="high-port-row">
      <div>
        <h3>
          <Link className="stretched-link" to={`/ports/${port.slug}`}>
            {port.port}
          </Link>
        </h3>
        <StatusBadge status={port.status} monitored={port.monitored} size="sm" note={againstNormal(port)} />
      </div>
      <p>
        <Num waiting value={port.waiting} missing={MISSING_REASON.waiting} /> <span>ships waiting</span>
      </p>
      <Icon name="chevron-right" size={18} />
    </li>
  );
}

interface StatusPanelProps {
  ports: UseQueryResult<PortsResponse>;
  /** Show the table with the ports that have status High on top. */
  onShowHigh: () => void;
}

/** Each port against its own past year, for the whole country. The sheet on the seam of the hero. */
export function StatusPanel({ ports: { data, error, isPending, refetch }, onShowHigh }: StatusPanelProps) {
  const phone = useMediaQuery(PHONE);
  const high = useMemo(() => sortPorts((data?.ports ?? []).filter((port) => port.status === 'high'), 'waiting', -1), [data]);
  const cells = high.slice(0, MOST_CELLS);
  const empty = data?.ports.length === 0;
  return (
    <section className="slab slab-seam status-summary" aria-labelledby="status-title" aria-busy={isPending || undefined}>
      <div className="status-summary-head">
        <SectionHeading id="status-title" size="lead">
          Each port against its own past year
        </SectionHeading>
        {data ? <DataDate date={data.as_of} /> : null}
      </div>
      {data && !empty ? (
        <>
          <div className="status-summary-body">
            <Counts ports={data.ports} />
            {high.length === 0 ? <p className="status-none-high">No port was High on this date.</p> : null}
          </div>
          {cells.length > 0 ? (
            <ul className={phone ? 'high-port-rows' : 'high-ports'} aria-label="Ports with status High">
              {cells.map((port) => (phone ? <HighPortRow key={port.slug} port={port} /> : <HighPort key={port.slug} port={port} />))}
            </ul>
          ) : null}
          {high.length > cells.length ? (
            <p className="high-ports-all">
              <button type="button" className="button button-outline" onClick={onShowHigh}>
                All {high.length} ports with status High
              </button>
            </p>
          ) : null}
        </>
      ) : (
        <div className="status-summary-body status-summary-wait">
          {empty ? (
            <EmptyState title="No monitored ports in this snapshot">
              <p>The API returned an empty port list for this data date.</p>
            </EmptyState>
          ) : error && !isPending ? (
            <ErrorState error={error} title="The port figures could not be loaded" onRetry={() => void refetch()} />
          ) : (
            <Loading label="Loading each port’s status" />
          )}
        </div>
      )}
    </section>
  );
}
