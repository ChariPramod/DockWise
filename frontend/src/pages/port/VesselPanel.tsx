import { usePortVessels } from '../../api/queries';
import type { Vessel, VesselsResponse } from '../../api/types';
import { DataTableDisclosure } from '../../components/charts/common';
import { VesselLegend, VesselMap } from '../../components/maps/VesselMap';
import { vesselStyle } from '../../components/maps/vesselMarkers';
import { Num } from '../../components/Num';
import { Panel } from '../../components/Panel';
import { QueryView } from '../../components/QueryView';
import { EmptyState, Unavailable } from '../../components/States';
import { formatHourUtc, formatHours, formatLength, formatProbability } from '../../lib/display';

/** Why a ship has no remaining-wait figure, in the words of the table cell. */
function noEstimate(v: Vessel): string | undefined {
  if (v.state === 'berth') return 'at berth';
  if (v.state === 'idle') return 'idle';
  if (!v.no_estimate_reason) return undefined;
  // the API gives a short reason, then the detail after a semicolon
  return v.no_estimate_reason.startsWith('waited ') ? 'waited too long to judge' : v.no_estimate_reason.split(';')[0];
}

function VesselTable({ data }: { data: VesselsResponse }) {
  const items = [...data.items].sort((a, b) => a.state.localeCompare(b.state) || (a.name ?? '').localeCompare(b.name ?? ''));
  // the remaining-wait columns appear only when the snapshot has the estimate
  const remaining = items.some((v) => v.p_berth_24h !== undefined && v.p_berth_24h !== null);
  return (
    <div className="table-scroll" role="region" aria-label="Ships at the port" tabIndex={0}>
      <table className="data-table compact">
        <caption>Ships waiting, idle or at berth in the last observed hour.</caption>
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
                    <Num value={v.waited_hours ?? null} format={formatHours} missing={noEstimate(v)} />
                  </td>
                  <td className="num-cell">
                    <Num value={v.p_berth_24h ?? null} format={formatProbability} missing={noEstimate(v)} />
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
          // A snapshot without the ship list is not a port without ships.
          if (data.available === false) {
            return (
              <Unavailable title="Ship positions are not published" reason={data.reason}>
                <p className="state-hint">
                  Without the ship list this panel cannot say which ships were waiting or at berth at {portName}; it does not mean
                  there were none.
                </p>
              </Unavailable>
            );
          }
          if (data.items.length === 0) {
            return (
              <EmptyState title="No ships waiting or at berth in the last observed hour">
                <p>The archive shows no cargo ships or tankers waiting or at berth at {portName} in its last hour of data.</p>
              </EmptyState>
            );
          }
          const berth = data.items.filter((v) => v.state === 'berth').length;
          const idle = data.items.filter((v) => v.state === 'idle').length;
          const waiting = data.items.length - berth - idle;
          const located = data.items.filter((v) => v.lat !== null && v.lon !== null).length;
          return (
            <>
              <p className="summary-line">
                Positions at <strong>{formatHourUtc(data.as_of_hour) ?? 'an unknown hour'}</strong>: {waiting} waiting and {berth} at
                berth. These are single-hour counts; the daily figures above average all 24 hours.
                {idle > 0
                  ? ` ${idle} more ${idle === 1 ? 'has' : 'have'} been waiting for over 30 days: idle rather than queueing, and not counted.`
                  : null}
              </p>
              <VesselLegend waiting={waiting} idle={idle} berth={berth} />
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
