import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { isApiError } from '../api/client';
import { queryKeys, usePorts, usePortStatus } from '../api/queries';
import type { PortStatusResponse } from '../api/types';
import { Callout, ErrorState, Loading, StaleNotice } from '../components/States';
import { StatusBadge } from '../components/StatusBadge';
import { usePageTitle } from '../lib/misc';
import { FlaggedDaysPanel } from './port/FlaggedDaysPanel';
import { ForecastPanel } from './port/ForecastPanel';
import { QueuePanel } from './port/QueuePanel';
import { StatusPanel } from './port/StatusPanel';
import { VesselPanel } from './port/VesselPanel';
import { WaitTimePanel } from './port/WaitTimePanel';

function PortNotFound({ query, candidates }: { query: string; candidates: string[] }) {
  const all = usePorts(false);
  const slugByName = new Map((all.data?.ports ?? []).map((p) => [p.port, p.slug]));
  return (
    <>
      <header className="page-head">
        <h1>No port matches “{query}”</h1>
      </header>
      {candidates.length ? (
        <div className="panel">
          <p>That name fits more than one port. Did you mean:</p>
          <ul className="link-list">
            {candidates.map((name) => (
              <li key={name}>
                <Link to={`/ports/${slugByName.get(name) ?? encodeURIComponent(name)}`}>{name}</Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p>
          Check the spelling, or pick a port from the <Link to="/">overview</Link>.
        </p>
      )}
    </>
  );
}

function PortHeader({ port }: { port: PortStatusResponse }) {
  return (
    <header className="page-head port-head">
      <p className="eyebrow">
        <Link to={`/?region=${encodeURIComponent(port.region)}`}>{port.region}</Link>
        {port.locode ? <span> · {port.locode}</span> : null}
      </p>
      <h1>{port.port}</h1>
      <div className="port-head-row">
        <StatusBadge status={port.status} monitored={port.monitored} large />
        <Link to={`/compare?ports=${encodeURIComponent(port.slug)}`} className="button button-secondary">
          Compare with other ports
        </Link>
      </div>
    </header>
  );
}

export default function PortPage() {
  const { slug = '' } = useParams();
  const status = usePortStatus(slug);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const port = status.data;
  usePageTitle(port?.port ?? 'Port');

  // /ports/Savannah or /ports/USSAV resolve on the server; settle on the canonical slug.
  useEffect(() => {
    if (port && port.slug !== slug) {
      queryClient.setQueryData(queryKeys.port(port.slug), port);
      navigate(`/ports/${port.slug}`, { replace: true });
    }
  }, [port, slug, navigate, queryClient]);

  if (status.isPending) {
    return (
      <>
        <header className="page-head">
          <h1>Port</h1>
        </header>
        <Loading label="Loading port" />
      </>
    );
  }

  if (!port) {
    if (isApiError(status.error, 'not_found')) return <PortNotFound query={slug} candidates={status.error.candidates} />;
    return (
      <>
        <header className="page-head">
          <h1>Port</h1>
        </header>
        <ErrorState error={status.error} title="This port could not be loaded" onRetry={() => void status.refetch()} />
      </>
    );
  }

  return (
    <article className="port-page">
      <PortHeader port={port} />
      {status.isError ? <StaleNotice error={status.error} updatedAt={status.dataUpdatedAt} onRetry={() => void status.refetch()} /> : null}
      {port.note ? (
        <Callout title="Not monitored" tone="warning">
          {port.note}
        </Callout>
      ) : null}
      {port.quirk ? <Callout title="Note on this port's record">{port.quirk}</Callout> : null}
      <div className="panel-grid">
        <StatusPanel port={port} />
        <WaitTimePanel slug={port.slug} portName={port.port} monitored={port.monitored} />
      </div>
      <QueuePanel slug={port.slug} />
      <ForecastPanel slug={port.slug} observed={port.waiting} />
      <VesselPanel slug={port.slug} portName={port.port} />
      <FlaggedDaysPanel slug={port.slug} dataDate={port.date} />
    </article>
  );
}
