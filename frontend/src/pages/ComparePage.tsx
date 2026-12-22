import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useCompare, useMeta, usePorts, useQueues } from '../api/queries';
import type { CompareResponse, CompareRow } from '../api/types';
import { Band } from '../components/Band';
import { CompareChart, type CompareSeries } from '../components/charts/CompareChart';
import { LegendKey } from '../components/charts/common';
import { PageHead } from '../components/Headings';
import { PageDate } from '../components/PageDate';
import { Icon } from '../components/Icon';
import { DateText, Num } from '../components/Num';
import { Panel } from '../components/Panel';
import { QueryView } from '../components/QueryView';
import { SegmentedControl } from '../components/SegmentedControl';
import { Callout, EmptyState, ErrorState, Loading } from '../components/States';
import { StatusBadge } from '../components/StatusBadge';
import {
  CATEGORICAL,
  CATEGORICAL_SHAPES,
  formatHours,
  formatPercentChange,
  formatProbability,
  formatSigned,
  MISSING_REASON,
} from '../lib/display';
import { cx, resolveSlots, usePageTitle } from '../lib/misc';
import { RANGE_OPTIONS, rangeParams, type RangeId } from './port/QueuePanel';

export const MAX_PORTS = 4;

/** The `ports` search parameter as a clean list: trimmed, de-duplicated, at most four. */
export function parseSelection(raw: string | null): string[] {
  const seen = new Set<string>();
  for (const part of (raw ?? '').split(',')) {
    const value = part.trim();
    if (value) seen.add(value);
  }
  return [...seen].slice(0, MAX_PORTS);
}

/** Whether a row is the port a selected entry names: by slug (what the picker puts in the URL), key, name or LOCODE. */
function isPortNamed(row: CompareRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  return [row.slug, row.key, row.port, row.locode].some((v) => typeof v === 'string' && v.toLowerCase() === q);
}

/**
 * Pair each selected entry with its row, by port, so that a row never shows under another
 * port's name, even while the rows on screen still answer the previous selection.
 *
 * Other names the API resolves (aliases such as "LA-LB") are paired by position, and only
 * when the rows answer exactly this selection (`sameSelection`): the API answers in the
 * order asked, leaving out the names it could not match (listed in not_found).
 */
export function pairRows(selected: readonly string[], data: CompareResponse, sameSelection = false): Map<string, CompareRow> {
  const out = new Map<string, CompareRow>();
  const taken = new Set<CompareRow>();
  for (const key of selected) {
    const row = data.ports.find((r) => !taken.has(r) && isPortNamed(r, key));
    if (row) {
      out.set(key, row);
      taken.add(row);
    }
  }
  if (!sameSelection) return out;
  const missing = new Set(data.not_found.map((m) => m.query));
  selected
    .filter((key) => !missing.has(key))
    .forEach((key, i) => {
      const row = data.ports[i];
      if (row && !out.has(key) && !taken.has(row)) {
        out.set(key, row);
        taken.add(row);
      }
    });
  return out;
}

const SUGGESTIONS: [string, string][] = [
  ['savannah', 'charleston'],
  ['los-angeles-long-beach', 'oakland'],
  ['houston', 'new-orleans'],
];

const color = (slot: number) => CATEGORICAL[slot % CATEGORICAL.length] ?? CATEGORICAL[0];
const shape = (slot: number) => CATEGORICAL_SHAPES[slot % CATEGORICAL_SHAPES.length] ?? CATEGORICAL_SHAPES[0];

function SlotKey({ slot }: { slot: number }) {
  return <LegendKey item={{ color: color(slot), symbol: shape(slot) }} />;
}

interface Metric {
  label: string;
  render: (row: CompareRow) => ReactNode;
}

function metricsFor(rows: CompareRow[]): Metric[] {
  const horizon = rows.find((r) => typeof r.forecast_horizon_days === 'number')?.forecast_horizon_days ?? 7;
  return [
    { label: 'Status', render: (r) => <StatusBadge status={r.status} monitored={r.monitored} /> },
    { label: 'Ships waiting', render: (r) => <Num waiting value={r.waiting} missing={MISSING_REASON.waiting} /> },
    { label: 'Ships at berth', render: (r) => <Num value={r.at_berth} missing={MISSING_REASON.waiting} /> },
    { label: 'Waiting, 7-day average', render: (r) => <Num waiting value={r.waiting_7d_avg} missing="no sampled days in the last 7 days" /> },
    {
      label: 'Change vs prior 7 days',
      render: (r) => <Num value={r.change_vs_prior_7d} format={formatSigned} missing={MISSING_REASON.change} />,
    },
    { label: 'Vs normal', render: (r) => <Num value={r.vs_normal_pct} format={formatPercentChange} missing={MISSING_REASON.vsNormal} /> },
    { label: 'Normal (median waiting)', render: (r) => <Num value={r.normal.waiting_median} /> },
    { label: 'Busy day (90th percentile)', render: (r) => <Num value={r.normal.waiting_p90} /> },
    {
      label: `Forecast, ${horizon} days ahead (median)`,
      render: (r) => (
        <>
          <Num value={r.forecast_7d_p50} missing="no forecast published for this port" />
          {r.forecast_direction ? <span className="cell-sub">{r.forecast_direction}</span> : null}
        </>
      ),
    },
    {
      label: 'Chance a cargo ship waits',
      render: (r) => <Num value={r.probability_of_waiting} format={formatProbability} missing="no wait estimate published" />,
    },
    {
      label: 'Median wait, cargo ship',
      render: (r) => <Num value={r.wait_hours_p50} format={formatHours} missing="no wait estimate published" />,
    },
    { label: 'Region', render: (r) => r.region },
  ];
}

interface FiguresTableProps {
  data: CompareResponse;
  selected: string[];
  slots: Record<string, number>;
  /** The rows answer this selection, not the previous one (still on screen while it loads). */
  sameSelection: boolean;
}

function FiguresTable({ data, selected, slots, sameSelection }: FiguresTableProps) {
  const paired = pairRows(selected, data, sameSelection);
  const columns = selected.flatMap((key) => {
    const row = paired.get(key);
    return row ? [{ key, row }] : [];
  });
  // Rows of an earlier selection that share no port with this one: nothing to show yet.
  if (columns.length === 0) return <Loading label="Loading the comparison" />;
  const metrics = metricsFor(columns.map((c) => c.row));

  return (
    <div className="table-scroll" role="region" aria-label="Comparison table" tabIndex={0}>
      <table className="data-table compare-table sticky-first">
        <caption>
          Figures for <DateText iso={data.as_of} />. Ship counts are daily averages. A dash means the figure is not available.
        </caption>
        <thead>
          <tr>
            <th scope="col">Measure</th>
            {columns.map(({ key, row }) => (
              <th key={key} scope="col">
                <span className="compare-col-head">
                  <SlotKey slot={slots[key] ?? 0} />
                  <Link to={`/ports/${row.slug}`}>{row.port}</Link>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {metrics.map((m) => (
            <tr key={m.label}>
              <th scope="row">{m.label}</th>
              {columns.map(({ key, row }) => (
                <td key={key}>{m.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const MEASURES = [
  { value: 'waiting', label: 'Waiting' },
  { value: 'at_berth', label: 'At berth' },
] as const;
type Measure = (typeof MEASURES)[number]['value'];

function HistoryPanel({ selected, slots, names }: { selected: string[]; slots: Record<string, number>; names: Map<string, string> }) {
  const [range, setRange] = useState<RangeId>('90d');
  const [measure, setMeasure] = useState<Measure>('waiting');
  const meta = useMeta();
  const queues = useQueues(selected, rangeParams(range, meta.data?.first_day));
  const label = measure === 'waiting' ? 'Ships waiting' : 'Ships at berth';

  const withKeys = queues.map((q, i) => ({ q, key: selected[i] ?? '' }));
  const loaded = withKeys.filter(({ q }) => q.data !== undefined);
  const failed = withKeys.filter(({ q }) => q.data === undefined && q.isError);
  const pending = withKeys.some(({ q }) => q.isPending);
  const refreshing = withKeys.some(({ q }) => q.isFetching || q.isPlaceholderData);
  const first = loaded[0]?.q.data;

  const series: CompareSeries[] = loaded.map(({ q, key }) => ({
    key: `slot${slots[key] ?? 0}`,
    label: q.data?.port ?? names.get(key) ?? key,
    slot: slots[key] ?? 0,
    points: (q.data?.series ?? []).map((p) => ({ date: p.date, value: measure === 'waiting' ? p.waiting : p.at_berth })),
  }));
  const anyPoints = series.some((s) => s.points.length > 0);

  return (
    <Panel
      title="History, overlaid"
      dataDate={first ? first.end : undefined}
      dataDateLabel="Data through"
      actions={
        <>
          <SegmentedControl label="Measure" options={MEASURES} value={measure} onChange={setMeasure} />
          <SegmentedControl label="History window" options={RANGE_OPTIONS} value={range} onChange={setRange} />
        </>
      }
    >
      {failed.map(({ q, key }) => (
        <ErrorState
          key={key}
          error={q.error}
          title={`History for ${names.get(key) ?? key} could not be loaded`}
          onRetry={() => void q.refetch()}
        />
      ))}
      {pending && loaded.length === 0 ? <Loading label="Loading history" /> : null}
      {first && !anyPoints ? (
        <EmptyState title="No days with data in this window">
          <p>Try a longer window.</p>
        </EmptyState>
      ) : null}
      {first && anyPoints ? (
        <div className={cx('query-view', refreshing && 'is-refreshing')} aria-busy={refreshing || undefined}>
          <CompareChart series={series} start={first.start} end={first.end} measure={label} />
        </div>
      ) : null}
    </Panel>
  );
}

export default function ComparePage() {
  usePageTitle('Compare ports');
  const [params, setParams] = useSearchParams();
  const selected = useMemo(() => parseSelection(params.get('ports')), [params]);
  const [pinned, setPinned] = useState<Record<string, number>>({});
  const slots = resolveSlots(selected, pinned, MAX_PORTS);
  const ports = usePorts(true);
  const compare = useCompare(selected);
  const sameSelection = !compare.isPlaceholderData;

  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of ports.data?.ports ?? []) map.set(p.slug, p.port);
    if (compare.data) for (const [key, row] of pairRows(selected, compare.data, sameSelection)) map.set(key, row.port);
    return map;
  }, [ports.data, compare.data, sameSelection, selected]);

  const commit = (next: string[], nextPinned: Record<string, number>) => {
    setPinned(nextPinned);
    const p = new URLSearchParams(params);
    if (next.length) p.set('ports', next.join(','));
    else p.delete('ports');
    setParams(p, { replace: true });
  };
  const add = (key: string) => {
    if (!key || selected.includes(key) || selected.length >= MAX_PORTS) return;
    const next = [...selected, key];
    commit(next, resolveSlots(next, slots, MAX_PORTS));
  };
  const remove = (key: string) => {
    const keep = { ...slots };
    delete keep[key];
    commit(
      selected.filter((k) => k !== key),
      keep,
    );
  };

  const options = (ports.data?.ports ?? []).filter((p) => !selected.includes(p.slug));
  const available = new Set((ports.data?.ports ?? []).map((p) => p.slug));
  const suggestions = SUGGESTIONS.filter((pair) => pair.every((s) => available.has(s)));
  const full = selected.length >= MAX_PORTS;

  return (
    <>
      <PageHead
        title="Compare ports"
        lede="Pick two to four ports to see their figures side by side and their history on one chart."
        aside={<PageDate />}
      />
      <Band space="none">
        <Panel title="Ports to compare">
          {selected.length ? (
            <ul className="chips" aria-label={`Selected ports, ${selected.length} of ${MAX_PORTS}`}>
              {selected.map((key) => {
                const name = names.get(key) ?? key;
                return (
                  <li key={key} className="chip">
                    <SlotKey slot={slots[key] ?? 0} />
                    <span>{name}</span>
                    <button type="button" className="icon-button" onClick={() => remove(key)} aria-label={`Remove ${name}`}>
                      <Icon name="close" size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <div className="filter-row">
            <label className="field">
              <span className="field-label">Add a port</span>
              <select value="" onChange={(e) => add(e.target.value)} disabled={full || !ports.data}>
                <option value="">{full ? 'Four ports selected (the most)' : ports.data ? 'Choose a monitored port…' : 'Loading ports…'}</option>
                {options.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.port} ({p.region})
                  </option>
                ))}
              </select>
            </label>
            <p className="filter-summary" aria-live="polite">
              {selected.length} of {MAX_PORTS} selected
            </p>
          </div>
          {ports.isError && !ports.data ? (
            <ErrorState error={ports.error} title="The port list could not be loaded" onRetry={() => void ports.refetch()} />
          ) : null}
        </Panel>

        {selected.length < 2 ? (
          <EmptyState title={selected.length === 1 ? 'Add one more port to compare' : 'Pick at least two ports'}>
            {suggestions.length ? (
              <>
                <p>Or start from a common pair:</p>
                <ul className="link-list">
                  {suggestions.map((pair) => (
                    <li key={pair.join(',')}>
                      <Link to={`/compare?ports=${pair.join(',')}`}>{pair.map((s) => names.get(s) ?? s).join(' and ')}</Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </EmptyState>
        ) : (
          <>
            <Panel title="Side by side" dataDate={compare.data ? compare.data.as_of : undefined}>
              <QueryView query={compare} loadingLabel="Loading the comparison" errorTitle="The comparison could not be loaded">
                {(data) => (
                  <>
                    {data.not_found
                      .filter((miss) => selected.includes(miss.query))
                      .map((miss) => (
                        <Callout key={miss.query} title={`No port matches “${miss.query}”`} tone="warning">
                          <p>{miss.candidates.length ? `Did you mean: ${miss.candidates.join(', ')}?` : 'Remove it and pick a port from the list.'}</p>
                        </Callout>
                      ))}
                    {data.ports.length ? <FiguresTable data={data} selected={selected} slots={slots} sameSelection={sameSelection} /> : null}
                    {/* The least-waiting port of the previous selection may not be in this one. */}
                    {data.least_waiting && sameSelection ? (
                      <p className="summary-line">
                        Fewest ships waiting on <DateText iso={data.as_of} />: <strong>{data.least_waiting}</strong>.
                      </p>
                    ) : null}
                  </>
                )}
              </QueryView>
            </Panel>
            <HistoryPanel selected={selected} slots={slots} names={names} />
          </>
        )}
      </Band>
    </>
  );
}
