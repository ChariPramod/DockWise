import type { MetaResponse } from '../../api/types';
import { useMeta } from '../../api/queries';
import { DateText, Missing, Num } from '../../components/Num';
import { humanize } from '../../components/KeyValue';
import { QueryView } from '../../components/QueryView';
import { RefreshBar } from '../../components/RefreshBar';
import { DAILY_FROM } from '../../lib/chart';
import { formatDate, formatInteger } from '../../lib/display';
import { MethodFacts, MethodSection } from './MethodSection';
import { SNAPSHOT, SOURCES } from './sections';

/** "2026-12-22T19:56:56+00:00": "December 22, 2026, 19:56 UTC". */
function formatBuilt(value: string): string | null {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  const utc = new Date(time).toISOString();
  return `${formatDate(utc.slice(0, 10), { long: true })}, ${utc.slice(11, 16)} UTC`;
}

function DaysCovered({ firstDay }: { firstDay: string }) {
  if (firstDay >= DAILY_FROM) {
    return (
      <>
        Every day from <DateText long iso={firstDay} /> on
      </>
    );
  }
  return (
    <>
      Every day from <DateText long iso={DAILY_FROM} /> on, and selected days from <DateText long iso={firstDay} />
    </>
  );
}

function SnapshotFigures({ meta }: { meta: MetaResponse }) {
  const rules = meta.models.labels;
  return (
    <>
      <dl className="snapshot-figures">
        <div>
          <dt>monitored ports</dt>
          <dd>
            <Num value={meta.ports_monitored} format={formatInteger} />
          </dd>
        </div>
        <div>
          <dt>days processed</dt>
          <dd>
            <Num value={meta.days_built} format={formatInteger} />
          </dd>
        </div>
        <div>
          <dt>latest day in the data</dt>
          <dd>
            <DateText iso={meta.as_of} />
          </dd>
        </div>
      </dl>
      <MethodFacts
        facts={[
          { label: 'Days covered', value: <DaysCovered firstDay={meta.first_day} /> },
          { label: 'Built', value: formatBuilt(meta.built_at) ?? <Missing inline reason="the snapshot does not say when it was built" /> },
          {
            label: 'Kind of data',
            value: meta.live_feed ? 'The archive that NOAA publishes once a quarter, and a live feed.' : 'Archive only. NOAA publishes it once a quarter.',
          },
          {
            label: 'Counting rules',
            value: rules ? <span className="method-version">{rules}</span> : <Missing inline reason="the snapshot does not name its counting rules" />,
          },
        ]}
      />
    </>
  );
}

export function Snapshot() {
  const meta = useMeta();
  return (
    <MethodSection id={SNAPSHOT} busy={meta.isPending}>
      <div className="snapshot-body">
        <RefreshBar />
        <QueryView query={meta} loadingLabel="Loading the snapshot" errorTitle="The snapshot could not be loaded">
          {(data) => <SnapshotFigures meta={data} />}
        </QueryView>
      </div>
    </MethodSection>
  );
}

const SOURCE_NAMES: Record<string, string> = {
  positions: 'Ship positions',
  port_registry: 'Ports',
  geofences: 'Anchorages and docks',
  validation: 'Official counts',
};

export function Sources() {
  const meta = useMeta();
  return (
    <MethodSection id={SOURCES} busy={meta.isPending}>
      <div className="sources-body">
        <QueryView query={meta} loadingLabel="Loading the sources" errorTitle="The sources could not be loaded">
          {({ sources }) => (
            <MethodFacts facts={Object.entries(sources).map(([key, text]) => ({ label: SOURCE_NAMES[key] ?? humanize(key), value: text }))} />
          )}
        </QueryView>
      </div>
    </MethodSection>
  );
}
