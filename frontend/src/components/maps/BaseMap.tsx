import L, { type LatLngBoundsLiteral } from 'leaflet';
import { useEffect, useState, type ReactNode } from 'react';
import { AttributionControl, MapContainer, Pane, Polygon, Polyline, TileLayer, useMap } from 'react-leaflet';
import '../../styles/coast.css';
import { ANCHORAGE_CREDIT, useChart, type Chart } from './chart';

export const LOWER_48: LatLngBoundsLiteral = [
  [24.3, -125.0],
  [49.5, -66.8],
];
export const HAWAII: LatLngBoundsLiteral = [
  [18.8, -160.4],
  [22.4, -154.7],
];
export const ALASKA: LatLngBoundsLiteral = [
  [51.0, -170.0],
  [71.5, -129.5],
];

/** Room around the fitted area, for marks that sit on its edge. */
const PADDING = 24;
/** Closer than this, the outlines show how coarse they are. */
const CLOSEST = { national: 10, port: 14 };

/** Map tiles in place of our own land, for those who set VITE_TILE_URL. */
function tileSource(): { url: string; attribution: string | undefined } | null {
  const url = import.meta.env.VITE_TILE_URL?.trim();
  return url ? { url, attribution: import.meta.env.VITE_TILE_ATTRIBUTION?.trim() } : null;
}

/**
 * The panes of the background, from back to front. Leaflet's own marks start at 400. `grid`
 * is free for lines of latitude and longitude: on a chart they run over the land and under
 * its coast.
 */
export const PANES = { anchorages: 310, land: 320, grid: 330, coast: 340 } as const;

/**
 * One pane of shapes. Leaflet cuts shapes off a little outside the view, and by default so
 * little that the cut shows while the map is dragged.
 */
function ShapePane({ name, children }: { name: keyof typeof PANES; children: (renderer: L.Renderer) => ReactNode }) {
  const [renderer] = useState(() => L.svg({ pane: name, padding: 0.5 }));
  return (
    <Pane name={name} style={{ zIndex: PANES[name], pointerEvents: 'none' }}>
      {children(renderer)}
    </Pane>
  );
}

/** Buff land and its coast line. The water is the background of the map itself. */
function Land({ chart }: { chart: Chart }) {
  return (
    <>
      <ShapePane name="land">
        {(renderer) => (
          <Polygon
            positions={chart.land}
            className="chart-land"
            renderer={renderer}
            stroke={false}
            interactive={false}
            smoothFactor={0.5}
            attribution={chart.credit}
          />
        )}
      </ShapePane>
      <ShapePane name="coast">
        {(renderer) => (
          <Polyline positions={chart.coast} className="chart-coast" renderer={renderer} interactive={false} smoothFactor={0.5} />
        )}
      </ShapePane>
    </>
  );
}

/** Charted anchorages, outlined in magenta. Some reach over the shore: the land covers that part. */
function Anchorages({ chart }: { chart: Chart }) {
  if (chart.anchorages.length === 0) return null;
  return (
    <ShapePane name="anchorages">
      {(renderer) =>
        chart.anchorages.map((area, i) => (
          <Polygon
            key={i}
            positions={area.shape}
            className="chart-anchorage"
            renderer={renderer}
            interactive={false}
            smoothFactor={0.5}
            attribution={ANCHORAGE_CREDIT}
          />
        ))
      }
    </ShapePane>
  );
}

/** Fit the map to `bounds` whenever they change. */
export function FitView({ bounds, maxZoom, padding = PADDING }: { bounds: LatLngBoundsLiteral; maxZoom?: number; padding?: number }) {
  const map = useMap();
  const key = JSON.stringify(bounds);
  useEffect(() => {
    map.fitBounds(JSON.parse(key) as LatLngBoundsLiteral, { padding: [padding, padding], maxZoom });
  }, [map, key, maxZoom, padding]);
  return null;
}

/** Leaflet only notices window resizes; also redraw when the container itself changes size. */
export function ResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

/** Keep the view inside the area that has land, so that nobody sees where the land was cut off. */
function StayInside({ bounds }: { bounds: LatLngBoundsLiteral }) {
  const map = useMap();
  useEffect(() => {
    const limit = () => map.setMinZoom(Math.min(map.getBoundsZoom(bounds, true), map.getMaxZoom()));
    map.setMaxBounds(bounds);
    limit();
    map.on('resize', limit);
    return () => {
      map.off('resize', limit);
    };
  }, [map, bounds]);
  return null;
}

interface ChartMapProps {
  /** The area to show first, and again whenever it changes. */
  bounds: LatLngBoundsLiteral;
  /** Slug of the port whose surroundings to draw. Without it, the national map. */
  port?: string;
  /** Do not zoom in further than this to fit `bounds`. Default: as far as the map goes. */
  maxZoom?: number;
  /** Pixels to keep free around `bounds`. Default 24; 0 for an area that has its own margin. */
  padding?: number;
  /** A picture: no zoom, no dragging, no stop for the keyboard. */
  still?: boolean;
  /** Marks, as react-leaflet layers. */
  children?: ReactNode;
}

/**
 * The map all pages share: our own land, coast and anchorages on water, with the credit for
 * them, or tiles where VITE_TILE_URL is set. It fills its parent, which sets the size, so
 * nothing moves when the land arrives. Marks do not wait for the land and do not need it.
 */
export function ChartMap({ bounds, port, maxZoom, padding = PADDING, still = false, children }: ChartMapProps) {
  const tiles = tileSource();
  const { data: chart } = useChart(port, { enabled: tiles === null || port !== undefined });
  return (
    <MapContainer
      key={port ?? 'national'}
      bounds={bounds}
      boundsOptions={{ padding: [padding, padding], maxZoom }}
      maxZoom={tiles ? 19 : CLOSEST[port === undefined ? 'national' : 'port']}
      maxBoundsViscosity={1}
      // Shapes are sharp at any zoom, so `bounds` can fit exactly. Tiles are only at whole steps.
      zoomSnap={tiles ? 1 : 0}
      scrollWheelZoom={false}
      zoomControl={!still}
      dragging={!still}
      doubleClickZoom={!still}
      touchZoom={!still}
      boxZoom={!still}
      keyboard={!still}
      attributionControl={false}
      className={port === undefined ? 'map chart-map' : 'map chart-map chart-map-port'}
    >
      {/* Only the sources, without Leaflet's own name and flag: a phone has room for one line. */}
      <AttributionControl prefix={false} />
      {tiles ? <TileLayer url={tiles.url} attribution={tiles.attribution} subdomains="abcd" maxZoom={19} /> : null}
      {chart && !tiles ? (
        <>
          <Land chart={chart} />
          <StayInside bounds={chart.bounds} />
        </>
      ) : null}
      {chart ? <Anchorages chart={chart} /> : null}
      <FitView bounds={bounds} maxZoom={maxZoom} padding={padding} />
      <ResizeWatcher />
      {children}
    </MapContainer>
  );
}

export function boundsOf(points: readonly [number, number][]): LatLngBoundsLiteral | null {
  if (points.length === 0) return null;
  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;
  for (const [lat, lon] of points) {
    south = Math.min(south, lat);
    north = Math.max(north, lat);
    west = Math.min(west, lon);
    east = Math.max(east, lon);
  }
  // A single point still needs an area to fit.
  const pad = 0.05;
  return [
    [south - pad, west - pad],
    [north + pad, east + pad],
  ];
}
