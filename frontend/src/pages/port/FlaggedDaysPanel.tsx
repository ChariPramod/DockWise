import { Link } from 'react-router';
import { useAnomalies } from '../../api/queries';
import { AnomalyList } from '../../components/AnomalyList';
import { Panel } from '../../components/Panel';
import { QueryView } from '../../components/QueryView';
import { EmptyState, Unavailable } from '../../components/States';

export function FlaggedDaysPanel({ slug, dataDate }: { slug: string; dataDate: string }) {
  const anomalies = useAnomalies({ port: slug, limit: 10 });
  return (
    <Panel title="Recent flagged periods" dataDate={dataDate} dataDateLabel="Snapshot data date">
      <QueryView query={anomalies} loadingLabel="Loading flagged periods">
        {(data) => {
          if (!data.available) {
            return (
              <Unavailable title="Flagged periods are not published yet" reason="anomaly flags are not part of this snapshot">
                <p className="state-hint">
                  When published, the periods flagged as unusual for this port appear here, newest first.
                </p>
              </Unavailable>
            );
          }
          if (data.items.length === 0) {
            return <EmptyState title="No flagged periods for this port">Nothing is flagged at this port in the published data.</EmptyState>;
          }
          return (
            <>
              <AnomalyList items={data.items} showPort={false} />
              <p className="fine-print">
                <Link to={`/alerts?port=${encodeURIComponent(slug)}`}>All flagged periods for this port</Link>
              </p>
            </>
          );
        }}
      </QueryView>
    </Panel>
  );
}
