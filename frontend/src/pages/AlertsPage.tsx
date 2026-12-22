import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { isApiError } from '../api/client';
import { useAnomalies, useMeta, usePorts } from '../api/queries';
import type { Anomaly } from '../api/types';
import { AnomalyList } from '../components/AnomalyList';
import { Band } from '../components/Band';
import { PageHead } from '../components/Headings';
import { PageDate } from '../components/PageDate';
import { DateText } from '../components/Num';
import { Panel } from '../components/Panel';
import { QueryView } from '../components/QueryView';
import { EmptyState, ErrorState, Loading, Unavailable } from '../components/States';
import { usePageTitle } from '../lib/misc';

export const ALERT_LIMIT = 200;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "3 flagged periods (6 days in all)": periods, not days; the days only when every period says how long it ran. */
function periodCount(items: readonly Anomaly[]): string {
  const n = items.length;
  const periods = n === 1 ? '1 flagged period' : `${n.toLocaleString('en-US')} flagged periods`;
  if (!items.every((a) => typeof a.days === 'number' && Number.isFinite(a.days))) return periods;
  const days = items.reduce((sum, a) => sum + a.days, 0);
  return `${periods} (${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'} in all)`;
}

export default function AlertsPage() {
  usePageTitle('Alerts');
  const [params, setParams] = useSearchParams();
  const port = params.get('port')?.trim() ?? '';
  const sinceParam = params.get('since')?.trim() ?? '';
  const since = ISO_DAY.test(sinceParam) ? sinceParam : '';
  const meta = useMeta();
  const ports = usePorts(false);
  const anomalies = useAnomalies({ port: port || undefined, since: since || undefined, limit: ALERT_LIMIT });

  const slugByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of ports.data?.ports ?? []) map.set(p.key, p.slug);
    return map;
  }, [ports.data]);
  const portName = ports.data?.ports.find((p) => p.slug === port || p.key === port)?.port ?? port;
  const portOptions = useMemo(
    () => [...(ports.data?.ports ?? [])].filter((p) => p.monitored || p.slug === port).sort((a, b) => a.port.localeCompare(b.port)),
    [ports.data, port],
  );
  const knownPort = port === '' || portOptions.some((p) => p.slug === port);

  const update = (key: 'port' | 'since', value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHead
        title="Alerts"
        aside={<PageDate />}
        lede="Flagged periods: runs of one or more days when a port's queue was unusual for that port, newest first. A flag compares each day with the port's own history; it is not the same as the port's status."
      />
      <Band space="none">
        <div className="panel">
          <form className="filter-row" role="search" aria-label="Filter flagged periods" onSubmit={(e) => e.preventDefault()}>
            <label className="field">
              <span className="field-label">Port</span>
              <select value={knownPort ? port : ''} onChange={(e) => update('port', e.target.value)} disabled={!ports.data && !ports.isError}>
                <option value="">All ports</option>
                {portOptions.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.port}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Under way on or after (optional)</span>
              <input
                type="date"
                value={since}
                min={meta.data?.first_day}
                max={meta.data?.as_of}
                onChange={(e) => update('since', e.target.value)}
              />
            </label>
            {port || since ? (
              <button type="button" className="button button-secondary" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Clear filters
              </button>
            ) : null}
          </form>
        </div>

        <Panel
          title={port ? `Flagged periods at ${portName}` : 'Flagged periods, all ports'}
          dataDate={meta.data ? meta.data.as_of : undefined}
          dataDateLabel="Snapshot data date"
        >
          {!knownPort && port && !ports.isPending ? (
            <p className="muted">
              “{port}” is not in the port list; showing what the API returns for it.
            </p>
          ) : null}
          {anomalies.isPending ? (
            <Loading label="Loading flagged periods" />
          ) : !anomalies.data && isApiError(anomalies.error, 'not_found') ? (
            <ErrorState error={anomalies.error} title={`No port matches “${port}”`}>
              {anomalies.error.candidates.length ? <p>Did you mean: {anomalies.error.candidates.join(', ')}?</p> : null}
              <p>
                <Link to="/alerts">Show flagged periods for all ports</Link>
              </p>
            </ErrorState>
          ) : (
            <QueryView query={anomalies} loadingLabel="Loading flagged periods" errorTitle="Flagged periods could not be loaded">
              {(data) =>
                !data.available ? (
                  <Unavailable
                    title="Flagged periods are not published yet"
                    reason="this snapshot has no anomaly flags. They appear here once the anomaly job has run and the snapshot is rebuilt"
                  />
                ) : data.items.length === 0 ? (
                  // Says only what the API answered: no flag. Not that the queue was usual, nor that data exists.
                  <EmptyState title="No flagged periods match">
                    <p>
                      {since ? (
                        <>
                          No flagged period at {port ? portName : 'any port'} was under way on or after <DateText iso={since} />.
                        </>
                      ) : (
                        `Nothing is flagged at ${port ? portName : 'any port'}.`
                      )}
                    </p>
                  </EmptyState>
                ) : (
                  <>
                    <p className="summary-line">
                      {periodCount(data.items)}
                      {since ? (
                        <>
                          {' '}
                          under way on or after <DateText iso={since} />
                        </>
                      ) : null}
                      , newest first by start date.
                      {/* A date keeps the periods under way on or after it, so only a port can bring older ones in. */}
                      {data.count >= ALERT_LIMIT ? ` Showing the newest ${ALERT_LIMIT}${port ? '' : '; pick a port to see older ones'}.` : ''}
                    </p>
                    <AnomalyList items={data.items} showPort={!port} slugFor={(key) => slugByKey.get(key)} />
                  </>
                )
              }
            </QueryView>
          )}
        </Panel>
      </Band>
    </>
  );
}
