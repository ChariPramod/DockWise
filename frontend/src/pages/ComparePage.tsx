import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useCompare, usePorts } from '../api/queries';
import { Band } from '../components/Band';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { PageHead, SectionHeading } from '../components/Headings';
import { DataDate } from '../components/Num';
import { Outage, useOutage } from '../components/Outage';
import { PageDate } from '../components/PageDate';
import { RefreshBar } from '../components/RefreshBar';
import { Callout, ErrorState, Loading } from '../components/States';
import { cx, resolveSlots, usePageTitle } from '../lib/misc';
import { HistoryChart } from './compare/HistoryChart';
import { JudgedByPast } from './compare/JudgedByPast';
import { PortPicker } from './compare/PortPicker';
import { MAX_PORTS, pairRows, parseSelection, type ComparedPort } from './compare/selection';
import { SideBySide } from './compare/SideBySide';

const SUGGESTIONS: [string, string][] = [
  ['savannah', 'charleston'],
  ['los-angeles-long-beach', 'oakland'],
  ['houston', 'new-orleans'],
];

const PAST_YEAR = 365;

export default function ComparePage() {
  usePageTitle('Compare ports');
  const [params, setParams] = useSearchParams();
  const selected = useMemo(() => parseSelection(params.get('ports')), [params]);
  const [pinned, setPinned] = useState<Record<string, number>>({});
  const slots = resolveSlots(selected, pinned, MAX_PORTS);
  const ports = usePorts(true);
  const compare = useCompare(selected);
  // The rows answer this selection, not the previous one (still on screen while it loads).
  const sameSelection = !compare.isPlaceholderData;

  const columns = useMemo((): Omit<ComparedPort, 'slot'>[] => {
    if (!compare.data) return [];
    const paired = pairRows(selected, compare.data, sameSelection);
    return selected.flatMap((key) => {
      const row = paired.get(key);
      return row ? [{ key, row }] : [];
    });
  }, [compare.data, sameSelection, selected]);

  // Names and regions come with the list of ports, and for a port that is not in it with its figures.
  const known = useMemo(() => {
    const map = new Map((ports.data?.ports ?? []).map((port) => [port.slug, port]));
    for (const { key, row } of columns) map.set(key, row);
    return map;
  }, [ports.data, columns]);
  const names = useMemo(() => new Map([...known].map(([key, port]) => [key, port.port])), [known]);
  const notFound = (compare.data?.not_found ?? []).filter((miss) => selected.includes(miss.query));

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

  const suggestions = SUGGESTIONS.filter((pair) => pair.every((slug) => names.has(slug)));
  const compared = columns.map((column) => ({ ...column, slot: slots[column.key] ?? 0 }));
  const rows = columns.map(({ row }) => row);
  const windowDays = rows[0]?.normal.window_days ?? PAST_YEAR;
  const refreshing = compare.isPlaceholderData;
  const outage = useOutage(selected.length < 2 ? ports : compare);
  const head = (
    <PageHead
      title="Compare ports"
      lede="Pick two to four ports to see their figures side by side and their history on one chart."
      aside={<PageDate />}
    />
  );

  if (outage) {
    return (
      <>
        {head}
        <Outage outage={outage} />
      </>
    );
  }
  return (
    <>
      {head}
      <Band space="none" className="compare">
        <PortPicker
          ports={ports}
          onAdd={add}
          onRemove={remove}
          picked={selected.map((key) => ({
            key,
            slot: slots[key] ?? 0,
            name: names.get(key) ?? key,
            region: known.get(key)?.region ?? (notFound.some((miss) => miss.query === key) ? 'No port with this name' : null),
          }))}
        />

        <RefreshBar />

        {selected.length < 2 ? (
          <div className="compare-start inset">
            <SectionHeading size="lead">{selected.length === 1 ? 'Add one more port to compare' : 'Pick at least two ports'}</SectionHeading>
            {suggestions.length ? (
              <>
                <p>Or start from a common pair:</p>
                <ul className="link-list">
                  {suggestions.map((pair) => (
                    <li key={pair.join(',')}>
                      <Link to={`/compare?ports=${pair.join(',')}`}>{pair.map((slug) => names.get(slug)).join(' and ')}</Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        ) : (
          <>
            <section className="compare-section split" aria-labelledby="compare-history">
              <div className="split-side compare-words">
                <SectionHeading id="compare-history">Each port is judged by its own past</SectionHeading>
                <JudgedByPast rows={rows} windowDays={windowDays} />
              </div>
              <div className="split-main compare-chart">
                <ErrorBoundary label="Queue history">
                  <HistoryChart selected={selected} slots={slots} names={names} />
                </ErrorBoundary>
              </div>
            </section>

            <section className="compare-section compare-figures" aria-labelledby="compare-figures">
              <div className="compare-figures-head inset">
                <SectionHeading id="compare-figures">Side by side</SectionHeading>
                {compare.data ? <DataDate date={compare.data.as_of} /> : null}
              </div>
              {notFound.length ? (
                <div className="compare-notes inset">
                  {notFound.map((miss) => (
                    <Callout key={miss.query} title={`No port matches “${miss.query}”`} tone="warning">
                      <p>{miss.candidates.length ? `Did you mean: ${miss.candidates.join(', ')}?` : 'Remove it and pick a port from the list.'}</p>
                    </Callout>
                  ))}
                </div>
              ) : null}
              <ErrorBoundary label="Side by side">
                {compare.data && compared.length ? (
                  <div className={cx('compare-table query-view', refreshing && 'is-refreshing')} aria-busy={refreshing || undefined}>
                    <SideBySide asOf={compare.data.as_of} columns={compared} windowDays={windowDays} />
                  </div>
                ) : compare.isError && !compare.data ? (
                  <div className="inset compare-state">
                    <ErrorState error={compare.error} title="The figures could not be loaded" onRetry={() => void compare.refetch()} />
                  </div>
                ) : compare.isPending || refreshing ? (
                  <div className="inset compare-state compare-wait">
                    <Loading label="Loading the ports" />
                  </div>
                ) : null}
              </ErrorBoundary>
            </section>
          </>
        )}
      </Band>
    </>
  );
}
