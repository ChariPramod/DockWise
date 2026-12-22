import type { LatLngBoundsLiteral } from 'leaflet';
import { useEffect } from 'react';
import { TileLayer, useMap } from 'react-leaflet';

// USGS National Map: US government data, no key needed. Its tile order is z/y/x, and it has no
// tiles above zoom 16. Some open-sea tiles do not exist, which leaves plain background there.
const DEFAULT_TILES = {
  url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
  attribution:
    'Map: <a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS National Map</a>',
  maxNativeZoom: 16,
  // It is a colourful map: fade it so that the status marks stand out.
  opacity: 0.55,
};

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

/**
 * Basemap tiles with their required credit. VITE_TILE_URL replaces the default source;
 * VITE_TILE_ATTRIBUTION is the credit for it.
 */
export function BaseTiles() {
  const url = import.meta.env.VITE_TILE_URL?.trim();
  const attribution = import.meta.env.VITE_TILE_ATTRIBUTION?.trim();
  if (!url) return <TileLayer {...DEFAULT_TILES} maxZoom={19} />;
  return <TileLayer url={url} attribution={attribution} subdomains="abcd" maxZoom={19} />;
}

/** Fit the map to `bounds` whenever they change. */
export function FitView({ bounds, maxZoom = 10 }: { bounds: LatLngBoundsLiteral; maxZoom?: number }) {
  const map = useMap();
  const key = JSON.stringify(bounds);
  useEffect(() => {
    map.fitBounds(JSON.parse(key) as LatLngBoundsLiteral, { padding: [24, 24], maxZoom });
  }, [map, key, maxZoom]);
  return null;
}

/** Leaflet only notices window resizes; also redraw when the container itself changes size. */
export function ResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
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
