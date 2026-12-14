import { usePortVessels } from '../../api/queries';
import type { VesselsResponse } from '../../api/types';
import { DataTableDisclosure } from '../../components/charts/common';
import { VesselLegend, VesselMap } from '../../components/maps/VesselMap';
import { vesselStyle } from '../../components/maps/markers';
import { Num } from '../../components/Num';
import { Panel } from '../../components/Panel';
import { QueryView } from '../../components/QueryView';
import { EmptyState } from '../../components/States';
import { formatHourUtc, formatHours, formatLength, formatProbability } from '../../lib/display';

function VesselTable({ data }: { data: VesselsResponse }) {
  const items = [...data.items].sort((a, b) => a.state.localeCompare(b.state) || (a.name ?? '').localeCompare(b.name ?? ''));
  // the remaining-wait columns appear only when the snapshot has the estimate
  const remaining = items.some((v) => v.p_berth_24h !== undefined && v.p_berth_24h !== null);
  return (
    <div className="table-scroll" role="region" aria-label="Ships at the port" tabIndex={0}>
      <table className="data-table compact">
        <caption>Ships waiting or at berth in the last observed hour.</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">State</th>
            <th scope="col">Class</th>
            <th scope="col" className="num-cell">Length</th>
            {remaining ? (
              <>
                <th scope="col" className="num-cell">Waited so far</th>
                <th scope="col" className="num-cell">Chance of a berth within 24 h</th>
              </>
            ) : null}
            <th scope="col" className="num-cell">MMSI</th>
          </tr>
        </thead>
        <tbody>
          {items.map((v) => (
            <tr key={`${v.mmsi}-${v.state}`}>
              <th scope="row">{v.name ?? <span className="muted">Unnamed</span>}</th>
              <td>{vesselStyle(v.state).label}</td>
              <td>{v.class}</td>
              <td className="num-cell">
                <Num value={v.length_m} format={formatLength} />
              </td>
              {remaining ? (
                <>
                  <td className="num-cell">
                    <Num value={v.waited_hours ?? null} format={formatHours} missing={v.state === 'berth' ? 'at berth' : undefined} />
                  </td>
                  <td className="num-cell">
                    <Num value={v.p_berth_24h ?? null} format={formatProbability} missing={v.state === 'berth' ? 'at berth' : undefined} />
                  </td>
                </>
              ) : null}
              <td className="num-cell">{v.mmsi}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function VesselPanel({ slug, portName }: { slug: string; portName: string }) {
  const vessels = usePortVessels(slug);
  return (
    <Panel title="Ships at the port in the last observed hour" dataDate={vessels.data?.freshness.data_through}>
      <QueryView query={vessels} loadingLabel="Loading ship positions">
        {(data) => {
          if (data.items.length === 0) {
            return (
              <EmptyState title="No ships waiting or at berth in the last observed hour">
                <p>The archive shows no cargo ships or tankers waiting or at berth at {portName} in its last hour of data.</p>
              </EmptyState>
            );
          }
          const waiting = data.items.filter((v) => v.state !== 'berth').length;
          const berth = data.items.length - waiting;
          const located = data.items.filter((v) => v.lat !== null && v.lon !== null).length;
          return (
            <>
              <p className="summary-line">
                Positions at <strong>{formatHourUtc(data.as_of_hour) ?? 'an unknown hour'}</strong>: {waiting} waiting and {berth} at
                berth. These are single-hour counts; the daily figures above average all 24 hours.
              </p>
              <VesselLegend waiting={waiting} berth={berth} />
              <VesselMap vessels={data.items} label={`Map of ships waiting and at berth at ${portName}`} />
              {located < data.items.length ? (
                <p className="fine-print">{data.items.length - located} ships have no position and are only in the list.</p>
              ) : null}
              <DataTableDisclosure summary={`List of the ${data.items.length} ships`}>
                <VesselTable data={data} />
              </DataTableDisclosure>
            </>
          );
        }}
      </QueryView>
    </Panel>
  );
}
