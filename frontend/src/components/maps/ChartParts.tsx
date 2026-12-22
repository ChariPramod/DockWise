/** What makes a map a chart: grid, scale in nautical miles, names. All go inside a <ChartMap>. */
import L from 'leaflet';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Marker, Pane, Polyline, useMap } from 'react-leaflet';
import { cx } from '../../lib/misc';
import { PANES } from './BaseMap';
import { useChart, type Point } from './chart';
import { gridStep, multiples, scaleBar } from './graticule';
import { isOnLand } from './land';
import { SMALL_MAP, useMapView, useMapWidth } from './mapView';
import type { PlaceName } from './places';
import { nameSpot, type Spot } from './portName';

/** Lines of latitude and longitude, over the land and under its coast. Not on a small map. */
export function Graticule() {
  const map = useMap();
  useMapView(map);
  const [renderer] = useState(() => L.svg({ pane: 'grid', padding: 0.5 }));
  const width = useMapWidth(map);
  if (width === null || width < SMALL_MAP) return null;
  const view = map.getBounds();
  const { label } = gridStep({ south: view.getSouth(), north: view.getNorth(), west: view.getWest(), east: view.getEast() });
  // Further than the view, so that the lines are there while the map is dragged.
  const wide = view.pad(0.5);
  const lines: [number, number][][] = [
    ...multiples(wide.getSouth() * 60, wide.getNorth() * 60, label).map((m): [number, number][] => [
      [m / 60, wide.getWest()],
      [m / 60, wide.getEast()],
    ]),
    ...multiples(wide.getWest() * 60, wide.getEast() * 60, label).map((m): [number, number][] => [
      [wide.getSouth(), m / 60],
      [wide.getNorth(), m / 60],
    ]),
  ];
  return (
    <Pane name="grid" style={{ zIndex: PANES.grid, pointerEvents: 'none' }}>
      <Polyline positions={lines} className="chart-graticule" renderer={renderer} interactive={false} />
    </Pane>
  );
}

/**
 * The scale in nautical miles, in two halves. At the lower right, above the credit for the
 * map; on a small map at the upper right. On the left side instead where it would lie on one
 * of the `marks` and nothing is in its way there. `part`: how much of the width it may take,
 * a quarter if not given.
 */
export function ScaleBar({ marks = [], part }: { marks?: readonly Point[]; part?: number }) {
  const map = useMap();
  useMapView(map);
  const { x: width, y: height } = map.getSize();
  const { miles, px } = scaleBar(map.getCenter().lat, map.getZoom(), width, part);
  if (width === 0) return null;
  const small = width < SMALL_MAP;
  const margin = small ? 16 : 44;
  const [top, bottom] = small ? [0, 60] : [height - 80, height - 20];
  const covers = (left: number) =>
    marks.some((mark) => {
      const { x, y } = map.latLngToContainerPoint(mark);
      return x > left - 16 && x < left + px + 16 && y > top && y < bottom;
    });
  const left = covers(width - margin - px) && !covers(margin);
  return (
    <div
      className={cx('scale-bar', small && 'scale-bar-small')}
      style={{ width: px, ...(left ? { left: margin, right: 'auto' } : null) }}
      aria-hidden="true"
    >
      <span className="scale-bar-unit">nautical miles</span>
      <span className="scale-bar-line" />
      <span className="scale-bar-figures">
        <span>0</span>
        <span>{miles / 2}</span>
        <span>{miles}</span>
      </span>
    </div>
  );
}

const SHIFT = { start: '0', middle: '-50%', end: '-100%' } as const;

/** One name as a Leaflet icon without a size: the text hangs on its position by a transform. */
function nameIcon(name: Pick<PlaceName, 'text' | 'anchor' | 'kind' | 'onWater'>, dx = 0, dy = 0) {
  const { text, anchor = 'middle', kind = 'place', onWater } = name;
  const label = document.createElement('span');
  label.className = cx(`map-name map-name-${kind}`, onWater && 'is-on-water');
  label.style.transform = `translate(calc(${SHIFT[anchor]} + ${dx}px), calc(-50% + ${dy}px))`;
  for (const line of typeof text === 'string' ? [text] : text) {
    const row = document.createElement('span');
    row.textContent = line;
    label.append(row, ' ');
  }
  return L.divIcon({ className: 'map-marker map-name-anchor', html: label, iconSize: [0, 0] });
}

/** Names under the ships and over the coast. They do not grow with the zoom. */
export function NamePane({ children }: { children: ReactNode }) {
  return (
    <Pane name="names" style={{ zIndex: 590, pointerEvents: 'none' }}>
      {children}
    </Pane>
  );
}

/** Names of places and waters at fixed positions, as listed in places.ts. */
export function PlaceNames({ names }: { names: readonly PlaceName[] }) {
  const width = useMapWidth(useMap());
  const shown = useMemo(
    () =>
      names
        .filter(({ from = 0, below = Infinity }) => width !== null && width >= from && width < below)
        .map((name) => ({ name, icon: nameIcon(name) })),
    [names, width],
  );
  return (
    <NamePane>
      {shown.map(({ name, icon }, i) => (
        <Marker key={i} position={[name.lat, name.lon]} icon={icon} pane="names" interactive={false} keyboard={false} />
      ))}
    </NamePane>
  );
}

/** Weight 500 at 13px and 11px, a little wide so that no name is taken for shorter than it is. */
const LETTER = { md: 7.4, sm: 6.3 } as const;
/** What stands in the corners, as wide as the scale bar can be. A touch screen has larger buttons. */
const ZOOM_BUTTONS = 116;
const SCALE_BAR = 64;

interface PortNameProps {
  /** Slug of the port, for its land. */
  port: string;
  name: string;
  at: Point;
  /** Positions of the ships, which the name does not cover if there is a way around them. */
  ships: readonly Point[];
}

/**
 * The name of a port whose places nobody has set by hand. It looks for a free place around
 * the port, on land if it can, and looks again after a zoom but not while the map is dragged.
 */
export function PortName({ port, name, at, ships }: PortNameProps) {
  const map = useMap();
  const land = useChart(port).data?.land;
  const [spot, setSpot] = useState<Spot | null>(null);
  const [lat, lon] = at;
  useEffect(() => {
    const look = () => {
      const { x: width, y: height } = map.getSize();
      const small = width < SMALL_MAP;
      setSpot(
        nameSpot({
          at: map.latLngToContainerPoint([lat, lon]),
          text: { width: name.length * LETTER[small ? 'sm' : 'md'], height: 16 },
          map: { width, height },
          marks: ships.map((ship) => map.latLngToContainerPoint(ship)),
          taken: [
            small
              ? { left: 0, top: height - ZOOM_BUTTONS, right: 60, bottom: height }
              : { left: width - 60, top: 0, right: width, bottom: ZOOM_BUTTONS },
            { left: small ? width * 0.6 : 0, top: small ? 0 : height - 24, right: width, bottom: small ? SCALE_BAR : height },
            { left: small ? 0 : width * 0.65, top: height - (small ? 24 : 24 + SCALE_BAR), right: width, bottom: height },
          ],
          onLand: (x, y) => {
            if (!land) return true;
            const point = map.containerPointToLatLng([x, y]);
            return isOnLand([point.lat, point.lng], land);
          },
        }),
      );
    };
    look();
    map.on('zoomend resize', look);
    return () => void map.off('zoomend resize', look);
  }, [map, land, name, lat, lon, ships]);
  const icon = useMemo(() => (spot ? nameIcon({ text: name, kind: 'port', onWater: !land || spot.onWater }, spot.dx, spot.dy) : null), [name, land, spot]);
  return icon ? (
    <NamePane>
      <Marker position={at} icon={icon} pane="names" interactive={false} keyboard={false} />
    </NamePane>
  ) : null;
}
