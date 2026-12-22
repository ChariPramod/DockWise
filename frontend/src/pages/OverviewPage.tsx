import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { usePorts } from '../api/queries';
import { Band } from '../components/Band';
import { Outage, useOutage } from '../components/Outage';
import { RefreshBar } from '../components/RefreshBar';
import { Callout } from '../components/States';
import { usePageTitle } from '../lib/misc';
import { GoFurther } from './overview/GoFurther';
import { Hero } from './overview/Hero';
import { MapSection } from './overview/MapSection';
import { PortTable } from './overview/PortTable';
import { LONGEST_FIRST, type Sort } from './overview/sorting';
import { StatusPanel } from './overview/StatusPanel';
import { ValidationSection } from './overview/ValidationSection';

const TABLE_ID = 'ports-table';

export default function OverviewPage() {
  usePageTitle('Ships waiting at US ports');
  const [params, setParams] = useSearchParams();
  const [picks, setPicks] = useState(0);
  const [sort, setSort] = useState<Sort>(LONGEST_FIRST);
  const ports = usePorts(true);
  const outage = useOutage(ports);

  if (outage) {
    return (
      <>
        <Hero plain />
        <Outage outage={outage} />
      </>
    );
  }

  const { data } = ports;
  const asked = params.get('region') ?? '';
  const known = !data || asked === '' || data.ports.some((port) => port.region === asked);
  const region = known ? asked : '';
  const failed = !data && ports.isError;
  const none = data?.ports.length === 0;

  const pickRegion = (value: string) => {
    setPicks(picks + 1);
    const next = new URLSearchParams(params);
    if (value) next.set('region', value);
    else next.delete('region');
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const showHigh = () => {
    setSort({ key: 'status', dir: -1 });
    if (region) pickRegion('');
    document.getElementById(TABLE_ID)?.scrollIntoView?.();
  };

  return (
    <>
      <Hero map={!failed && !none} />
      <Band space="none" className="overview-body">
        <RefreshBar />
        <StatusPanel ports={ports} onShowHigh={showHigh} />
        {known ? null : (
          <Callout title="Unknown region" tone="warning">
            No monitored ports are in “{asked}”, so all regions are shown.
          </Callout>
        )}
        {/* Without the list there is neither a map nor a table, and the panel above says why. */}
        {failed || none ? null : (
          <>
            <MapSection ports={data?.ports} region={region} picks={picks} onRegion={pickRegion} tableId={TABLE_ID} />
            {data ? (
              <PortTable
                key={region}
                id={TABLE_ID}
                ports={region ? data.ports.filter((port) => port.region === region) : data.ports}
                region={region}
                date={data.as_of}
                sort={sort}
                onSort={setSort}
              />
            ) : null}
          </>
        )}
      </Band>
      <ValidationSection />
      <GoFurther ports={data?.ports} date={data?.as_of} />
    </>
  );
}
