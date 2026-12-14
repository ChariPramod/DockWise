import type { LatLngBoundsLiteral } from 'leaflet';
import { useEffect } from 'react';
import { TileLayer, useMap } from 'react-leaflet';

const DEFAULT_TILE_URL = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const DEFAULT_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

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

/** Basemap tiles with their required credit. Configurable with VITE_TILE_URL / VITE_TILE_ATTRIBUTION. */
export function BaseTiles() {
  const url = import.meta.env.VITE_TILE_URL?.trim() || DEFAULT_TILE_URL;
  const attribution = import.meta.env.VITE_TILE_ATTRIBUTION?.trim() || DEFAULT_ATTRIBUTION;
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
