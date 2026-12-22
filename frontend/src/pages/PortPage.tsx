import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { isApiError } from '../api/client';
import { queryKeys, usePorts, usePortStatus } from '../api/queries';
import type { PortsResponse } from '../api/types';
import { Band } from '../components/Band';
import { PageHead } from '../components/Headings';
import { slugOf, type Point } from '../components/maps/chart';
import { Outage, useOutage } from '../components/Outage';
import { RefreshBar } from '../components/RefreshBar';
import { ErrorState, Loading } from '../components/States';
import { usePageTitle } from '../lib/misc';
import { FlaggedDaysPanel } from './port/FlaggedDaysPanel';
import { ForecastPanel } from './port/ForecastPanel';
import { PortHead } from './port/PortHead';
import { QueuePanel } from './port/QueuePanel';
import { StatusPanel } from './port/StatusPanel';
import { VesselPanel } from './port/VesselPanel';
import { WaitTimePanel } from './port/WaitTimePanel';

function PortNotFound({ query, candidates }: { query: string; candidates: string[] }) {
  const all = usePorts(false);
  const slugByName = new Map((all.data?.ports ?? []).map((p) => [p.port, p.slug]));
  return (
    <>
      <PageHead title="No port with this name" />
      <Band>
        <div className="inset">
          {candidates.length ? (
            <>
              <p>“{query}” fits more than one port. Did you mean:</p>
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
              No port matches “{query}”. Check the spelling, or pick a port from the <Link to="/">overview</Link>.
            </p>
          )}
        </div>
      </Band>
    </>
  );
}

/** What a list of ports that is already here says about a port. It is not asked for. */
function useKnownPort(slug: string) {
  const client = useQueryClient();
  return client
    .getQueriesData<PortsResponse>({ queryKey: ['ports'] })
    .flatMap(([, data]) => data?.ports ?? [])
    .find((port) => port.slug === slug);
}

export default function PortPage() {
  const { slug = '' } = useParams();
  const status = usePortStatus(slug);
  const outage = useOutage(status);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const port = status.data;
  const listed = useKnownPort(slug);
  const known = port ?? listed;
  usePageTitle(known?.port ?? 'Port');

  // /ports/Savannah or /ports/USSAV resolve on the server; settle on the canonical slug.
  useEffect(() => {
    if (port && port.slug !== slug) {
      queryClient.setQueryData(queryKeys.port(port.slug), port);
      navigate(`/ports/${port.slug}`, { replace: true });
    }
  }, [port, slug, navigate, queryClient]);

  if (outage) {
    return (
      <>
        <PortHead known={known} />
        <Outage outage={outage} />
      </>
    );
  }
  if (!port && isApiError(status.error, 'not_found')) return <PortNotFound query={slug} candidates={status.error.candidates} />;

  // The archive has nothing for a few ports. Their note says so, and no section could say more.
  const empty = port !== undefined && port.waiting === null && port.at_berth === null && !port.monitored;
  // A port that is not monitored has figures of its past, but no forecast, estimate or flags.
  const monitored = known?.monitored ?? true;
  // Sections load beside the figures of the port, not after them. A name from the search field
  // first has to become the slug of a port.
  const ready = !empty && (port ? port.slug === slug : slugOf(slug) === slug);
  const name = known?.port ?? 'this port';
  return (
    <article className="port-page">
      <PortHead known={known} port={port} compare={empty ? undefined : slug} />
      <Band space="none" className="port-body">
        {empty ? null : (
          <div className="port-seam">
            <RefreshBar />
            {port ? (
              <StatusPanel port={port} />
            ) : (
              <div className="slab port-figures-wait">
                {status.isPending ? (
                  <Loading label="Loading the port’s figures" />
                ) : (
                  <ErrorState error={status.error} title="The port’s figures could not be loaded" onRetry={() => void status.refetch()} />
                )}
              </div>
            )}
          </div>
        )}
        {ready ? (
          <div className="port-sections" key={slug}>
            <VesselPanel slug={slug} portName={name} at={positionOf(known, status.isPending)} />
            <QueuePanel slug={slug} portName={known?.port} />
            {monitored ? (
              <>
                <ForecastPanel slug={slug} observed={port?.waiting ?? null} portName={known?.port} />
                <WaitTimePanel slug={slug} portName={name} />
                <FlaggedDaysPanel slug={slug} portName={name} />
              </>
            ) : null}
          </div>
        ) : null}
      </Band>
    </article>
  );
}

/** Undefined while it is not known, so that the map does not start in the wrong place. */
function positionOf(port: { lat: number | null; lon: number | null } | undefined, pending: boolean): Point | null | undefined {
  if (!port) return pending ? undefined : null;
  return port.lat === null || port.lon === null ? null : [port.lat, port.lon];
}
