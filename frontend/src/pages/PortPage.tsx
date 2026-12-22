import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { isApiError } from '../api/client';
import { queryKeys, usePorts, usePortStatus } from '../api/queries';
import type { PortStatusResponse } from '../api/types';
import { Band } from '../components/Band';
import { PageHead } from '../components/Headings';
import { PageDate } from '../components/PageDate';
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
      <PageHead title={`No port matches “${query}”`} />
      <Band>
        <div className="inset">
          {candidates.length ? (
            <>
              <p>That name fits more than one port. Did you mean:</p>
              <ul className="link-list">
                {candidates.map((name) => (
                  <li key={name}>
                    <Link to={`/ports/${slugByName.get(name) ?? encodeURIComponent(name)}`}>{name}</Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              Check the spelling, or pick a port from the <Link to="/">overview</Link>.
            </p>
          )}
        </div>
      </Band>
    </>
  );
}

function PortHeader({ port }: { port: PortStatusResponse }) {
  return (
    <PageHead
      size="lg"
      title={port.port}
      aside={<PageDate />}
      eyebrow={
        <>
          <Link to={`/?region=${encodeURIComponent(port.region)}`}>{port.region}</Link>
          {port.locode ? (
            <>
              {' · '}
              <span className="mono">{port.locode}</span>
            </>
          ) : null}
        </>
      }
    >
      <StatusBadge status={port.status} monitored={port.monitored} size="lg" />
      <Link to={`/compare?ports=${encodeURIComponent(port.slug)}`} className="button button-outline button-lg">
        Compare with other ports
      </Link>
    </PageHead>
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
        <PageHead title="Port" />
        <Band space="none">
          <Loading label="Loading port" />
        </Band>
      </>
    );
  }

  if (!port) {
    if (isApiError(status.error, 'not_found')) return <PortNotFound query={slug} candidates={status.error.candidates} />;
    return (
      <>
        <PageHead title="Port" />
        <Band space="none">
          <ErrorState error={status.error} title="This port could not be loaded" onRetry={() => void status.refetch()} />
        </Band>
      </>
    );
  }

  return (
    <article className="port-page">
      <PortHeader port={port} />
      <Band space="none">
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
      </Band>
    </article>
  );
}
