import type { Map as LeafletMap } from 'leaflet';
import { formatMinutes, gridStep, multiples } from './graticule';
import { useMapView } from './mapView';

/** Room around the map, in px: labels stand at the left and below. As in .ship-map-chart. */
const ROOM = { left: 60, right: 10, top: 10, bottom: 30 } as const;
const LONG = 8;
const SHORT = 4;

/**
 * The scale of latitude and longitude outside the frame of a map, on all four sides. It
 * follows the map while it is dragged. Decoration: nothing on the page depends on it.
 */
export function EdgeScale({ map }: { map: LeafletMap }) {
  useMapView(map, { during: true });
  const { x: width, y: height } = map.getSize();
  const view = map.getBounds();
  const box = { south: view.getSouth(), north: view.getNorth(), west: view.getWest(), east: view.getEast() };
  const step = gridStep(box);
  const isLong = (minutes: number) => Math.round(minutes) % step.label === 0;
  const lats = multiples(box.south * 60, box.north * 60, step.tick).map((m) => ({ m, y: map.latLngToContainerPoint([m / 60, box.west]).y }));
  const lons = multiples(box.west * 60, box.east * 60, step.tick).map((m) => ({ m, x: map.latLngToContainerPoint([box.south, m / 60]).x }));
  const ticks = [
    ...lats.map(({ m, y }) => {
      const long = isLong(m) ? LONG : SHORT;
      return `M0 ${y}h${-long}M${width} ${y}h${long}`;
    }),
    ...lons.map(({ m, x }) => {
      const long = isLong(m) ? LONG : SHORT;
      return `M${x} 0v${-long}M${x} ${height}v${long}`;
    }),
  ].join('');
  return (
    <svg
      className="edge-scale"
      width={width + ROOM.left + ROOM.right}
      height={height + ROOM.top + ROOM.bottom}
      viewBox={`${-ROOM.left} ${-ROOM.top} ${width + ROOM.left + ROOM.right} ${height + ROOM.top + ROOM.bottom}`}
      aria-hidden="true"
      focusable="false"
    >
      <path d={ticks} />
      {lats.filter(({ m }) => isLong(m)).map(({ m, y }) => (
        <text key={m} x={-ROOM.left} y={y} dy="0.33em">
          {formatMinutes(m, 'lat')}
        </text>
      ))}
      {lons.filter(({ m }) => isLong(m)).map(({ m, x }) => (
        <text key={m} x={x} y={height + 24} textAnchor="middle">
          {formatMinutes(m, 'lon')}
        </text>
      ))}
    </svg>
  );
}
