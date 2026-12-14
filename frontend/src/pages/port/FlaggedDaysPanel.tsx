import { Link } from 'react-router';
import { useAnomalies } from '../../api/queries';
import { AnomalyList } from '../../components/AnomalyList';
import { Panel } from '../../components/Panel';
import { QueryView } from '../../components/QueryView';
import { EmptyState, Unavailable } from '../../components/States';

export function FlaggedDaysPanel({ slug, dataDate }: { slug: string; dataDate: string }) {
  const anomalies = useAnomalies({ port: slug, limit: 10 });
  return (
    <Panel title="Recent flagged days" dataDate={dataDate} dataDateLabel="Snapshot data date">
      <QueryView query={anomalies} loadingLabel="Loading flagged days">
        {(data) => {
          if (!data.available) {
            return (
              <Unavailable title="Flagged days are not published yet" reason="anomaly flags are not part of this snapshot">
                <p className="state-hint">
                  When published, unusual days (queue surges, collapses in berth activity) appear here, newest first.
                </p>
              </Unavailable>
            );
          }
          if (data.items.length === 0) {
            return <EmptyState title="No flagged days for this port">Nothing unusual is flagged at this port in the published data.</EmptyState>;
          }
          return (
            <>
              <AnomalyList items={data.items} showPort={false} />
              <p className="fine-print">
                <Link to={`/alerts?port=${encodeURIComponent(slug)}`}>All flagged days for this port</Link>
              </p>
            </>
          );
        }}
      </QueryView>
    </Panel>
  );
}
