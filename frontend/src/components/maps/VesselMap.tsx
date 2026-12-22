import { useMemo } from 'react';
import { Marker, Popup } from 'react-leaflet';
import type { Vessel } from '../../api/types';
import { formatLength } from '../../lib/display';
import { Num } from '../Num';
import { boundsOf, ChartMap } from './BaseMap';
import { slugOf } from './chart';
import { VESSEL_STYLE, vesselIcon, vesselStyle, vesselSvg } from './vesselMarkers';

type Located = Vessel & { lat: number; lon: number };

const ICONS = { waiting: vesselIcon('waiting'), idle: vesselIcon('idle'), berth: vesselIcon('berth') };

function VesselMarker({ vessel }: { vessel: Located }) {
  const style = vesselStyle(vessel.state);
  const name = vessel.name ?? 'Unnamed vessel';
  return (
    <Marker
      position={[vessel.lat, vessel.lon]}
      icon={vessel.state === 'berth' ? ICONS.berth : vessel.state === 'idle' ? ICONS.idle : ICONS.waiting}
      title={`${name}: ${style.label.toLowerCase()}`}
      // The list below the map carries the same details for keyboard and screen-reader users.
      keyboard={false}
    >
      <Popup>
        <div className="map-popup">
          <p className="map-popup-title">{name}</p>
          <dl className="map-popup-figures">
            <div>
              <dt>State</dt>
              <dd>{style.label}</dd>
            </div>
            <div>
              <dt>Class</dt>
              <dd>{vessel.class}</dd>
            </div>
            <div>
              <dt>Length</dt>
              <dd>
                <Num value={vessel.length_m} format={formatLength} />
              </dd>
            </div>
            <div>
              <dt>MMSI</dt>
              <dd>{vessel.mmsi}</dd>
            </div>
          </dl>
        </div>
      </Popup>
    </Marker>
  );
}

export function VesselLegend({ waiting, idle, berth }: { waiting: number; idle: number; berth: number }) {
  const counts = { waiting, idle, berth };
  return (
    <ul className="status-legend compact" aria-label="Map key">
      {(['waiting', 'idle', 'berth'] as const).filter((state) => state !== 'idle' || idle > 0).map((state) => (
        <li key={state}>
          <span className="status-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: vesselSvg(state, 14) }} />
          <strong>{VESSEL_STYLE[state].label}</strong>
          <span className="muted">({counts[state]})</span>
        </li>
      ))}
    </ul>
  );
}

interface VesselMapProps {
  vessels: Vessel[];
  label: string;
  /** Slug of the port, for the coast around it. Default: the port of the first ship. */
  port?: string;
}

export function VesselMap({ vessels, label, port }: VesselMapProps) {
  const located = useMemo(() => vessels.filter((v): v is Located => v.lat !== null && v.lon !== null), [vessels]);
  const bounds = boundsOf(located.map((v) => [v.lat, v.lon] as [number, number]));
  const first = located[0];
  if (!bounds || !first) return null;
  return (
    <div className="map-frame map-frame-small" role="region" aria-label={label}>
      <ChartMap bounds={bounds} port={port ?? slugOf(first.port)} maxZoom={12}>
        {located.map((vessel) => (
          <VesselMarker key={`${vessel.mmsi}-${vessel.state}`} vessel={vessel} />
        ))}
      </ChartMap>
    </div>
  );
}
