import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { isApiError } from '../api/client';
import { useAnomalyPages, useMeta, usePorts } from '../api/queries';
import { Band } from '../components/Band';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { PageHead, SectionHeading } from '../components/Headings';
import { DateText } from '../components/Num';
import { PageDate } from '../components/PageDate';
import { Outage, useOutage } from '../components/Outage';
import { EmptyState, ErrorNotice, ErrorState, Loading, Unavailable } from '../components/States';
import { formatInteger, parseIsoDate, toIsoDate } from '../lib/display';
import { usePageTitle } from '../lib/misc';
import { FlagGuide } from './alerts/FlagGuide';
import { PeriodFilters, type PeriodFilter } from './alerts/PeriodFilters';
import { PeriodList } from './alerts/PeriodList';
import { usePeriodList } from './alerts/usePeriodList';

/** A calendar day, "2026-09-08", or "" for anything else. */
function dayParam(value: string): string {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseIsoDate(value) : null;
  return ms !== null && toIsoDate(ms) === value ? value : '';
}

function toParams(filter: PeriodFilter): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filter)) if (value) params.set(key, value);
  return params;
}

export default function AlertsPage() {
  usePageTitle('Alerts');
  const [params, setParams] = useSearchParams();
  const filter: PeriodFilter = {
    port: params.get('port')?.trim() ?? '',
    region: params.get('region')?.trim() ?? '',
    since: dayParam(params.get('since')?.trim() ?? ''),
  };
  const filtered = Boolean(filter.port || filter.region || filter.since);

  const meta = useMeta();
  const portList = usePorts(false);
  const ports = portList.data?.ports ?? [];
  const pages = useAnomalyPages(
    // Without a filter this is the request of the guide above the list, so that it is made once.
    filtered ? { port: filter.port || undefined, region: filter.region || undefined, since: filter.since || undefined } : {},
  );
  const outage = useOutage(pages);
  const view = usePeriodList(toParams(filter).toString(), pages);

  const answered = pages.data?.pages[0];
  const port = ports.find((p) => p.slug === filter.port || p.key === filter.port || p.port === (answered?.port ?? filter.port));
  const portName = port?.port ?? answered?.port ?? filter.port;
  const where = filter.port ? portName : filter.region ? `${filter.region} ports` : null;

  const linkFor = (key: string) => `/ports/${encodeURIComponent(ports.find((p) => p.key === key)?.slug ?? key)}`;
  const retry = () => void pages.refetch();

  let list: ReactNode;
  if (pages.isPending) {
    list = <Loading label="Loading the flagged periods" />;
  } else if (!answered) {
    if (filter.port && isApiError(pages.error, 'not_found')) {
      list = (
        <ErrorNotice title={`No port matches “${filter.port}”`}>
          {pages.error.candidates.length ? <p>Did you mean: {pages.error.candidates.join(', ')}?</p> : null}
          <p>
            <Link to="/alerts" replace>
              Show flagged periods for all ports
            </Link>
          </p>
        </ErrorNotice>
      );
    } else {
      list = <ErrorState error={pages.error} title="The flagged periods could not be loaded" onRetry={retry} />;
    }
  } else if (!answered.available) {
    list = (
      <Unavailable
        title="Flagged periods are not published yet"
        reason="this snapshot has no anomaly flags. They appear here once the anomaly job has run and the snapshot is rebuilt"
      />
    );
  } else if (view.total === 0) {
    // Says only what the API answered: no flag. Not that the queue was usual, nor that data exists.
    list = (
      <EmptyState title={filtered ? 'No flagged periods match' : 'No flagged periods'}>
        <p>
          {filter.since ? (
            <>
              No flagged period at {where ?? 'any port'} was under way on or after <DateText iso={filter.since} />.
            </>
          ) : (
            `Nothing is flagged at ${where ?? 'any port'} in the published data.`
          )}
        </p>
        {filtered ? (
          <p>
            <Link to="/alerts" replace>
              Clear filters
            </Link>
          </p>
        ) : null}
      </EmptyState>
    );
  }

  const head = (
    <PageHead
      title="Alerts"
      lede="Runs of one or more days when a port’s queue was unusual for that port, newest first."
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
      <FlagGuide ports={ports} portsPending={portList.isPending} />
      <Band space="none" className="flagged-periods">
        <section aria-labelledby="flagged-periods-title" aria-busy={pages.isPending || view.loading || undefined}>
          <div className="split period-list-head">
            <div className="split-side">
              <SectionHeading id="flagged-periods-title">Flagged periods</SectionHeading>
              <p className="period-summary" role="status">
                {answered?.available && view.total > 0 ? (
                  <>
                    Showing {formatInteger(view.count)} of {formatInteger(view.total)}, at {where ?? 'all ports'}
                    {filter.since ? (
                      <>
                        , under way on or after <DateText iso={filter.since} />
                      </>
                    ) : null}
                  </>
                ) : null}
              </p>
            </div>
            <div className="split-main">
              <PeriodFilters
                filter={filter}
                port={port}
                portName={portName}
                ports={ports}
                ready={!portList.isPending}
                firstDay={meta.data?.first_day}
                lastDay={meta.data?.as_of}
                onChange={(next) => setParams(toParams(next), { replace: true })}
              />
            </div>
          </div>
          <ErrorBoundary label="The flagged periods" resetKey={params.toString()}>
            {list ? (
              <div className="period-state">{list}</div>
            ) : (
              <PeriodList view={view} linkFor={linkFor} filtered={filtered} onePort={filter.port !== ''} />
            )}
          </ErrorBoundary>
        </section>
      </Band>
    </>
  );
}
