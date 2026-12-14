import { useMemo, useState } from 'react';
import { MapContainer, Marker, Popup } from 'react-leaflet';
import { Link } from 'react-router';
import type { PortSummary } from '../../api/types';
import { formatCount, formatPercentChange, statusMeta } from '../../lib/display';
import { Num } from '../Num';
import { SegmentedControl } from '../SegmentedControl';
import { StatusBadge, StatusIcon, shapeSvg } from '../StatusBadge';
import { ALASKA, BaseTiles, boundsOf, FitView, HAWAII, LOWER_48, ResizeWatcher } from './BaseMap';
import { markerDiameter, portIcon } from './markers';

type Located = PortSummary & { lat: number; lon: number };
type View = 'default' | 'hawaii' | 'alaska';

const hasLocation = (p: PortSummary): p is Located => p.lat !== null && p.lon !== null;

function PortMarker({ port }: { port: Located }) {
  const meta = statusMeta(port.status, port.monitored);
  const { icon, diameter } = useMemo(() => portIcon(meta, port.waiting), [meta, port.waiting]);
  const waiting = formatCount(port.waiting);
  const title = `${port.port}: ${waiting === null ? 'no figure for ships waiting' : `${waiting} ships waiting`}, status ${meta.label}`;
  return (
    <Marker
      position={[port.lat, port.lon]}
      icon={icon}
      title={title}
      keyboard
      riseOnHover
      // Smaller markers sit on top so that every port stays clickable.
      zIndexOffset={1000 - diameter * 10}
    >
      <Popup>
        <div className="map-popup">
          <p className="map-popup-title">
            <Link to={`/ports/${port.slug}`}>{port.port}</Link>
          </p>
          <StatusBadge status={port.status} monitored={port.monitored} />
          <dl className="map-popup-figures">
            <div>
              <dt>Ships waiting</dt>
              <dd>
                <Num value={port.waiting} />
              </dd>
            </div>
            <div>
              <dt>At berth</dt>
              <dd>
                <Num value={port.at_berth} />
              </dd>
            </div>
            <div>
              <dt>Vs normal</dt>
              <dd>
                <Num value={port.vs_normal_pct} format={formatPercentChange} missing="normal level under 0.5 ships" />
              </dd>
            </div>
          </dl>
        </div>
      </Popup>
    </Marker>
  );
}

function SizeKey() {
  const meta = statusMeta('normal');
  return (
    <ul className="size-key" aria-label="Marker size: ships waiting">
      {[1, 10, 40].map((n) => {
        const d = markerDiameter(n);
        return (
          <li key={n}>
            <span
              className="size-key-mark"
              aria-hidden="true"
              style={{ width: d, height: d }}
              dangerouslySetInnerHTML={{ __html: shapeSvg('circle', meta.color, d) }}
            />
            <span>{n}</span>
          </li>
        );
      })}
    </ul>
  );
}

function MapLegend() {
  const none = statusMeta(null);
  return (
    <div className="map-legend">
      <ul className="status-legend compact" aria-label="Marker shape and colour: status">
        {(['normal', 'elevated', 'high'] as const).map((level) => {
          const meta = statusMeta(level);
          return (
            <li key={level}>
              <StatusIcon shape={meta.shape} color={meta.color} />
              <strong>{meta.label}</strong>
            </li>
          );
        })}
        <li>
          <StatusIcon shape="ring" color={none.color} />
          <span>No figure</span>
        </li>
      </ul>
      <div className="size-key-wrap">
        <span className="legend-caption">Ships waiting</span>
        <SizeKey />
      </div>
    </div>
  );
}

interface PortMapProps {
  ports: PortSummary[];
  /** Fit to these ports (a region is selected) instead of the lower 48 states. */
  fitToPorts: boolean;
  /** id of the element that holds the same figures as a table, for the skip link. */
  tableId?: string;
}

export function PortMap({ ports, fitToPorts, tableId }: PortMapProps) {
  const [view, setView] = useState<View>('default');
  const located = useMemo(() => ports.filter(hasLocation), [ports]);
  const regions = useMemo(() => new Set(located.map((p) => p.region)), [located]);
  const fitted = boundsOf(located.map((p) => [p.lat, p.lon] as [number, number]));
  const defaultBounds = fitToPorts && fitted ? fitted : LOWER_48;
  const bounds = view === 'hawaii' ? HAWAII : view === 'alaska' ? ALASKA : defaultBounds;
  // Largest first, so smaller markers are drawn above them.
  const ordered = useMemo(() => [...located].sort((a, b) => (b.waiting ?? 0) - (a.waiting ?? 0)), [located]);

  const views: { value: View; label: string }[] = [{ value: 'default', label: fitToPorts ? 'Selected region' : 'Lower 48' }];
  if (!fitToPorts && regions.has('Hawaii')) views.push({ value: 'hawaii', label: 'Hawaii' });
  if (!fitToPorts && regions.has('Alaska')) views.push({ value: 'alaska', label: 'Alaska' });

  return (
    <div className="map-block">
      <div className="map-toolbar">
        {views.length > 1 ? <SegmentedControl label="Map area" options={views} value={view} onChange={setView} /> : <span />}
        {tableId ? (
          <a className="skip-inline" href={`#${tableId}`}>
            Skip map: same figures in the table
          </a>
        ) : null}
      </div>
      <div className="map-frame" role="region" aria-label="Map of monitored ports, coloured and shaped by status, sized by ships waiting">
        <MapContainer bounds={bounds} scrollWheelZoom={false} className="map" worldCopyJump>
          <BaseTiles />
          <FitView bounds={bounds} maxZoom={8} />
          <ResizeWatcher />
          {ordered.map((port) => (
            <PortMarker key={port.slug} port={port} />
          ))}
        </MapContainer>
      </div>
      <MapLegend />
    </div>
  );
}
