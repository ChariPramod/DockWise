import { useId, useState } from 'react';
import { Link } from 'react-router';
import type { PortSummary } from '../../api/types';

export interface PeriodFilter {
  /** The port's slug, or whatever the address says. "" for all ports. */
  port: string;
  region: string;
  /** ISO day, or "". */
  since: string;
}

interface PeriodFiltersProps {
  filter: PeriodFilter;
  /** The chosen port, when the address names one that the list knows. */
  port: PortSummary | undefined;
  /** What the API calls the chosen port, for one that the list does not know. */
  portName: string;
  ports: readonly PortSummary[];
  ready: boolean;
  firstDay: string | undefined;
  lastDay: string | undefined;
  onChange: (next: PeriodFilter) => void;
}

const inRange = (day: string, first: string | undefined, last: string | undefined) =>
  (first === undefined || day >= first) && (last === undefined || day <= last);

/** A year typed digit by digit passes through days such as 0002-09-08, which must not reach the address. */
function SinceField({ since, firstDay, lastDay, onChange }: { since: string; firstDay?: string; lastDay?: string; onChange: (day: string) => void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? since;
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        Under way on or after
      </label>
      <span className="date-field" data-empty={value === '' || undefined}>
        <input
          id={id}
          type="date"
          value={value}
          min={firstDay}
          max={lastDay}
          onChange={(e) => {
            const day = e.target.value;
            const usable = day === '' ? !e.target.validity?.badInput : inRange(day, firstDay, lastDay);
            setDraft(usable ? null : day);
            if (usable && day !== since) onChange(day);
          }}
          onBlur={() => setDraft(null)}
        />
        <span className="date-any" aria-hidden="true">
          Any date
        </span>
      </span>
    </div>
  );
}

export function PeriodFilters({ filter, port, portName, ports, ready, firstDay, lastDay, onChange }: PeriodFiltersProps) {
  const monitored = ports.filter((p) => p.monitored);
  const regions = [...new Set(monitored.map((p) => p.region))].sort();
  const options = monitored
    .filter((p) => !filter.region || p.region === filter.region)
    .sort((a, b) => a.port.localeCompare(b.port));
  const listed = port !== undefined && options.some((p) => p.slug === port.slug);

  const pickRegion = (region: string) => {
    const stays = !region || port?.region === region;
    onChange({ ...filter, region, port: stays ? filter.port : '' });
  };

  return (
    <form className="period-filters" role="search" aria-label="Filter flagged periods" onSubmit={(e) => e.preventDefault()}>
      <label className="field">
        <span className="field-label">Port</span>
        <select value={port?.slug ?? filter.port} onChange={(e) => onChange({ ...filter, port: e.target.value })} disabled={!ready}>
          <option value="">All ports</option>
          {/* What the address says stays visible, also when it is not in the list. */}
          {filter.port && !listed ? <option value={port?.slug ?? filter.port}>{portName}</option> : null}
          {options.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.port}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-label">Region</span>
        <select value={filter.region} onChange={(e) => pickRegion(e.target.value)} disabled={!ready}>
          <option value="">All regions</option>
          {filter.region && !regions.includes(filter.region) ? <option value={filter.region}>{filter.region}</option> : null}
          {regions.map((region) => (
            <option key={region} value={region}>
              {region}
            </option>
          ))}
        </select>
      </label>
      <SinceField since={filter.since} firstDay={firstDay} lastDay={lastDay} onChange={(since) => onChange({ ...filter, since })} />
      {filter.port || filter.region || filter.since ? (
        <Link to="/alerts" replace className="clear-filters">
          Clear filters
        </Link>
      ) : null}
    </form>
  );
}
