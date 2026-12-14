import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { isApiError } from '../api/client';
import { useAnomalies, useMeta, usePorts } from '../api/queries';
import { AnomalyList } from '../components/AnomalyList';
import { DateText } from '../components/Num';
import { Panel } from '../components/Panel';
import { QueryView } from '../components/QueryView';
import { EmptyState, ErrorState, Loading, Unavailable } from '../components/States';
import { usePageTitle } from '../lib/misc';

export const ALERT_LIMIT = 200;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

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
      <header className="page-head">
        <h1>Alerts</h1>
        <p className="lede">
          Flagged days: days when a port&apos;s queue was unusual for that port, newest first. A flag compares one day with the
          port&apos;s own history; it is not the same as the port&apos;s status.
        </p>
      </header>

      <form className="filter-row panel" role="search" aria-label="Filter flagged days" onSubmit={(e) => e.preventDefault()}>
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
          <span className="field-label">From date (optional)</span>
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

      <Panel
        title={port ? `Flagged days at ${portName}` : 'Flagged days, all ports'}
        dataDate={meta.data ? meta.data.as_of : undefined}
        dataDateLabel="Snapshot data date"
      >
        {!knownPort && port && !ports.isPending ? (
          <p className="muted">
            “{port}” is not in the port list; showing what the API returns for it.
          </p>
        ) : null}
        {anomalies.isPending ? (
          <Loading label="Loading flagged days" />
        ) : !anomalies.data && isApiError(anomalies.error, 'not_found') ? (
          <ErrorState error={anomalies.error} title={`No port matches “${port}”`}>
            {anomalies.error.candidates.length ? <p>Did you mean: {anomalies.error.candidates.join(', ')}?</p> : null}
            <p>
              <Link to="/alerts">Show flagged days for all ports</Link>
            </p>
          </ErrorState>
        ) : (
          <QueryView query={anomalies} loadingLabel="Loading flagged days" errorTitle="Flagged days could not be loaded">
            {(data) =>
              !data.available ? (
                <Unavailable
                  title="Flagged days are not published yet"
                  reason="this snapshot has no anomaly flags. They appear here once the anomaly job has run and the snapshot is rebuilt"
                />
              ) : data.items.length === 0 ? (
                <EmptyState title="No flagged days match">
                  <p>
                    {port ? `Nothing was flagged at ${portName}` : 'Nothing was flagged'}
                    {since ? (
                      <>
                        {' '}
                        on or after <DateText iso={since} />
                      </>
                    ) : null}
                    . That means the queue stayed within its usual range, not that no data exists.
                  </p>
                </EmptyState>
              ) : (
                <>
                  <p className="summary-line">
                    {data.count === 1 ? '1 flagged day' : `${data.count.toLocaleString('en-US')} flagged days`}
                    {since ? (
                      <>
                        {' '}
                        from <DateText iso={since} />
                      </>
                    ) : null}
                    , newest first.
                    {data.count >= ALERT_LIMIT ? ` Showing the newest ${ALERT_LIMIT}; pick a port or a start date to see older ones.` : ''}
                  </p>
                  <AnomalyList items={data.items} showPort={!port} slugFor={(key) => slugByKey.get(key)} />
                </>
              )
            }
          </QueryView>
        )}
      </Panel>
    </>
  );
}
