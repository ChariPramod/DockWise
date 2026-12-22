import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { usePorts } from '../api/queries';
import type { PortSummary, PortsResponse } from '../api/types';
import { Band } from '../components/Band';
import { PageHead } from '../components/Headings';
import { PageDate } from '../components/PageDate';
import { PortMap } from '../components/maps/PortMap';
import { DateText, Figure, Num } from '../components/Num';
import { Panel } from '../components/Panel';
import { QueryView } from '../components/QueryView';
import { Callout, EmptyState } from '../components/States';
import { StatusBadge, StatusIcon } from '../components/StatusBadge';
import { compareNullable, formatPercentChange, formatSigned, MISSING_REASON, STATUS_LEVELS, statusMeta } from '../lib/display';
import { usePageTitle } from '../lib/misc';

type SortKey = 'port' | 'region' | 'waiting' | 'at_berth' | 'status' | 'change_vs_prior_7d' | 'vs_normal_pct';
type Dir = 1 | -1;

const COLUMNS: { key: SortKey; label: string; numeric: boolean; firstDir: Dir }[] = [
  { key: 'port', label: 'Port', numeric: false, firstDir: 1 },
  { key: 'region', label: 'Region', numeric: false, firstDir: 1 },
  { key: 'waiting', label: 'Ships waiting', numeric: true, firstDir: -1 },
  { key: 'at_berth', label: 'At berth', numeric: true, firstDir: -1 },
  { key: 'status', label: 'Status', numeric: false, firstDir: -1 },
  { key: 'change_vs_prior_7d', label: 'Change vs prior 7 days', numeric: true, firstDir: -1 },
  { key: 'vs_normal_pct', label: 'Vs normal', numeric: true, firstDir: -1 },
];

function sortValue(port: PortSummary, key: SortKey): number | string | null {
  if (key === 'status') {
    const rank = statusMeta(port.status, port.monitored).rank;
    return rank < 0 ? null : rank;
  }
  return port[key];
}

export function sortPorts(ports: readonly PortSummary[], key: SortKey, dir: Dir): PortSummary[] {
  return [...ports].sort((a, b) => compareNullable(sortValue(a, key), sortValue(b, key), dir) || a.port.localeCompare(b.port));
}

function PortsTable({ id, ports, date }: { id: string; ports: PortSummary[]; date: string }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: Dir }>({ key: 'waiting', dir: -1 });
  const rows = useMemo(() => sortPorts(ports, sort.key, sort.dir), [ports, sort]);
  const active = COLUMNS.find((c) => c.key === sort.key);

  const toggle = (key: SortKey) =>
    setSort((prev) => {
      if (prev.key === key) return { key, dir: prev.dir === 1 ? -1 : 1 };
      return { key, dir: COLUMNS.find((c) => c.key === key)?.firstDir ?? 1 };
    });

  return (
    <div className="table-scroll" id={id} role="region" aria-label="Monitored ports table" tabIndex={0}>
      <table className="data-table sticky-first">
        <caption>
          Monitored ports on <DateText iso={date} />, sorted by {active?.label.toLowerCase()} ({sort.dir === -1 ? 'highest first' : 'lowest first'}
          ). Ship counts are daily averages; a dash means the figure is not available.
        </caption>
        <thead>
          <tr>
            {COLUMNS.map((col) => {
              const isActive = sort.key === col.key;
              const ariaSort = isActive ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none';
              return (
                <th key={col.key} scope="col" aria-sort={ariaSort} className={col.numeric ? 'num-cell' : undefined}>
                  <button type="button" className="sort-button" onClick={() => toggle(col.key)}>
                    {col.label}
                    <span className="sort-indicator" aria-hidden="true">
                      {isActive ? (sort.dir === 1 ? '▲' : '▼') : '↕'}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.slug}>
              <th scope="row">
                <Link to={`/ports/${p.slug}`}>{p.port}</Link>
                {p.locode ? <span className="cell-sub">{p.locode}</span> : null}
              </th>
              <td>{p.region}</td>
              <td className="num-cell">
                <Num waiting value={p.waiting} missing={MISSING_REASON.waiting} />
              </td>
              <td className="num-cell">
                <Num value={p.at_berth} missing={MISSING_REASON.waiting} />
              </td>
              <td>
                <StatusBadge status={p.status} monitored={p.monitored} />
              </td>
              <td className="num-cell">
                <Num value={p.change_vs_prior_7d} format={formatSigned} missing={MISSING_REASON.change} />
              </td>
              <td className="num-cell">
                <Num value={p.vs_normal_pct} format={formatPercentChange} missing={MISSING_REASON.vsNormal} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusSummary({ ports }: { ports: PortSummary[] }) {
  const counts = useMemo(() => {
    const out = { normal: 0, elevated: 0, high: 0, none: 0 };
    for (const p of ports) {
      const key = statusMeta(p.status, p.monitored).key;
      if (key === 'normal' || key === 'elevated' || key === 'high') out[key] += 1;
      else out.none += 1;
    }
    return out;
  }, [ports]);
  return (
    <ul className="figures" aria-label="Ports by status">
      {[...STATUS_LEVELS].reverse().map((level) => {
        const meta = statusMeta(level);
        return (
          <Figure
            key={level}
            as="li"
            label={
              <>
                <StatusIcon shape={meta.shape} color={meta.color} /> {meta.label}
              </>
            }
            note={counts[level] === 1 ? 'port' : 'ports'}
          >
            {counts[level]}
          </Figure>
        );
      })}
      {counts.none ? (
        <Figure as="li" label="No status" note={counts.none === 1 ? 'port' : 'ports'}>
          {counts.none}
        </Figure>
      ) : null}
    </ul>
  );
}

function OverviewBody({ data, region, onRegionChange }: { data: PortsResponse; region: string; onRegionChange: (region: string) => void }) {
  const regions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of data.ports) counts.set(p.region, (counts.get(p.region) ?? 0) + 1);
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data.ports]);
  const known = region === '' || regions.some(([name]) => name === region);
  const selected = known ? region : '';
  const shown = useMemo(() => (selected ? data.ports.filter((p) => p.region === selected) : data.ports), [data.ports, selected]);

  if (data.ports.length === 0) {
    return <EmptyState title="No monitored ports in this snapshot">The API returned an empty port list for this data date.</EmptyState>;
  }

  return (
    <>
      <div className="panel">
        <div className="filter-row">
          <label className="field">
            <span className="field-label">Region</span>
            <select value={selected} onChange={(e) => onRegionChange(e.target.value)}>
              <option value="">All regions ({data.ports.length} ports)</option>
              {regions.map(([name, count]) => (
                <option key={name} value={name}>
                  {name} ({count})
                </option>
              ))}
            </select>
          </label>
          <p className="filter-summary" aria-live="polite">
            Showing {shown.length} of {data.count} monitored ports on <DateText iso={data.as_of} />.
          </p>
        </div>
        {!known ? (
          <Callout title="Unknown region" tone="warning">
            No monitored ports are in “{region}”, so all regions are shown.
          </Callout>
        ) : null}
        <StatusSummary ports={shown} />
      </div>
      <Panel
        title="Map"
        dataDate={data.as_of}
        description="Shape and colour show each port's status against its own past year; size shows ships waiting. Select a marker for figures."
      >
        <PortMap key={selected || 'all'} ports={shown} fitToPorts={selected !== ''} tableId="ports-table" />
      </Panel>
      <Panel title="Ports" dataDate={data.as_of}>
        <PortsTable id="ports-table" ports={shown} date={data.as_of} />
      </Panel>
    </>
  );
}

export default function OverviewPage() {
  usePageTitle('Overview');
  const [params, setParams] = useSearchParams();
  const region = params.get('region') ?? '';
  const ports = usePorts(true);

  const setRegion = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('region', value);
    else next.delete('region');
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHead
        title="Ships waiting at US ports"
        aside={<PageDate />}
        lede="Cargo ships and tankers waiting at anchor for a berth, and ships at berth, at each monitored US seaport on the data date. Status compares each port with its own past year."
      />
      <Band space="none">
        <QueryView query={ports} loadingLabel="Loading monitored ports" errorTitle="Port figures could not be loaded">
          {(data) => <OverviewBody data={data} region={region} onRegionChange={setRegion} />}
        </QueryView>
      </Band>
    </>
  );
}
