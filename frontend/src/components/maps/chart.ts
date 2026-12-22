/**
 * The app's own map background: static files in public/maps/, made by docs/make_maps.py.
 * `us.json` is the national map, `ports/<slug>.json` the surroundings of one port.
 */
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { LatLngBoundsLiteral } from 'leaflet';

/** [west, south, east, north] in degrees. */
type Box = readonly [number, number, number, number];
/** A ring as in the file: the first point, then the step to each next point, in 1 / scale degrees. */
type PackedRing = readonly number[];

export interface MapFile {
  scale: number;
  bounds: Box;
  /** Where the land was cut, or two sources meet: a line along one of these is not a coast. */
  cuts: Box[];
  sources: string[];
  /** Polygons: the outer ring, then its lakes. */
  land: PackedRing[][];
  anchorages?: { name: string | null; rings: PackedRing[][] }[];
}

export type Point = [lat: number, lon: number];

export interface Anchorage {
  name: string | null;
  shape: Point[][][];
}

export interface Chart {
  /** The area the file covers. Beyond it there is no land to draw. */
  bounds: LatLngBoundsLiteral;
  land: Point[][][];
  /** The edge of the land without the cuts, as lines. */
  coast: Point[][];
  anchorages: Anchorage[];
  /** Credit for the land, as HTML for the corner of the map. */
  credit: string;
}

/** Where each source named in a file is described. A name that is not here is left out. */
const SOURCES: Record<string, string> = {
  'US Census Bureau': 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html',
  NOAA: 'https://nauticalcharts.noaa.gov/learn/encdirect/',
  'Natural Earth': 'https://www.naturalearthdata.com/',
};
export const ANCHORAGE_CREDIT = 'Anchorages: <a href="https://marinecadastre.gov/">NOAA</a>';

function creditOf(sources: readonly string[]): string {
  const links = sources.flatMap((name) => (SOURCES[name] ? [`<a href="${SOURCES[name]}">${name}</a>`] : []));
  return `Coast: ${links.join(', ')}`;
}

function unpack(ring: PackedRing, scale: number): Point[] {
  const points: Point[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < ring.length; i += 2) {
    x += ring[i] ?? 0;
    y += ring[i + 1] ?? 0;
    points.push([y / scale, x / scale]);
  }
  return points;
}

/** True if the line from `a` to `b` runs along an edge of one of the boxes. */
function alongCut([aLat, aLon]: Point, [bLat, bLon]: Point, cuts: readonly Box[]): boolean {
  const at = (p: number, q: number, edge: number) => Math.abs(p - edge) < 1e-6 && Math.abs(q - edge) < 1e-6;
  return cuts.some(([west, south, east, north]) => {
    const onLon = at(aLon, bLon, west) || at(aLon, bLon, east);
    const onLat = at(aLat, bLat, south) || at(aLat, bLat, north);
    // the edge itself, not its extension beyond the corners
    const inside = (p: number, low: number, high: number) => p > low - 1e-6 && p < high + 1e-6;
    return (onLon && inside(aLat, south, north) && inside(bLat, south, north)) ||
      (onLat && inside(aLon, west, east) && inside(bLon, west, east));
  });
}

/** The ring as lines, broken where it runs along a cut. */
function coastOf(ring: Point[], cuts: readonly Box[]): Point[][] {
  const lines: Point[][] = [];
  let line: Point[] = [];
  const close = () => {
    if (line.length > 1) lines.push(line);
    line = [];
  };
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    if (alongCut(a, b, cuts)) return close();
    if (line.length === 0) line.push(a);
    line.push(b);
  });
  close();
  return lines;
}

export function readChart(file: MapFile): Chart {
  const [west, south, east, north] = file.bounds;
  const land = file.land.map((polygon) => polygon.map((ring) => unpack(ring, file.scale)));
  return {
    bounds: [
      [south, west],
      [north, east],
    ],
    land,
    coast: land.flat().flatMap((ring) => coastOf(ring, file.cuts)),
    anchorages: (file.anchorages ?? []).map(({ name, rings }) => ({
      name,
      shape: rings.map((polygon) => polygon.map((ring) => unpack(ring, file.scale))),
    })),
    credit: creditOf(file.sources),
  };
}

/** The server has no such map. Asking again will not help. */
class MissingMapError extends Error {}

async function fetchChart(path: string, signal: AbortSignal): Promise<Chart> {
  const response = await fetch(`${import.meta.env.BASE_URL}maps/${path}.json`, { signal });
  if (response.status === 404) throw new MissingMapError(`no map file ${path}`);
  if (!response.ok) throw new Error(`map file ${path}: HTTP ${response.status}`);
  const text = await response.text();
  try {
    return readChart(JSON.parse(text) as MapFile);
  } catch {
    // A server set up for client-side routes answers an unknown path with index.html.
    throw new MissingMapError(`map file ${path} is not a map`);
  }
}

/**
 * The background around a port (its slug), or the national one without a port. The file
 * loads once per visit, when the first map that needs it opens. An error means that the map
 * stays plain water: nothing else on the page depends on it.
 */
export function useChart(port?: string, { enabled = true }: { enabled?: boolean } = {}): UseQueryResult<Chart> {
  const path = port === undefined ? 'us' : `ports/${port}`;
  return useQuery({
    queryKey: ['map', path],
    queryFn: ({ signal }) => fetchChart(path, signal),
    enabled,
    staleTime: Infinity,
    retry: (failures, error) => !(error instanceof MissingMapError) && failures < 2,
    // Each part of a map that mounts later would otherwise ask again for a file that is not there.
    retryOnMount: false,
  });
}

/**
 * The lower 48 states by themselves, for the first view of the national map. The same coast
 * as in `us.json`, which holds all of America as one shape.
 */
export function useUsLand({ enabled = true }: { enabled?: boolean } = {}): UseQueryResult<Chart> {
  return useQuery({
    queryKey: ['map', 'us-land'],
    queryFn: ({ signal }) => fetchChart('us-land', signal),
    enabled,
    staleTime: Infinity,
    retry: (failures, error) => !(error instanceof MissingMapError) && failures < 2,
  });
}

/** Nautical miles: one is a minute of latitude. */
const NEAR = 10;
const LEAST_HEIGHT = 12;

interface Extent {
  south: number;
  north: number;
  west: number;
  east: number;
}

function extentOf(points: readonly Point[]): Extent {
  const out = { south: 90, north: -90, west: 360, east: -360 };
  for (const [lat, lon] of points) {
    out.south = Math.min(out.south, lat);
    out.north = Math.max(out.north, lat);
    out.west = Math.min(out.west, lon);
    out.east = Math.max(out.east, lon);
  }
  return out;
}

const corners = (e: Extent): Point[] => [
  [e.south, e.west],
  [e.north, e.east],
];

/** Distance from a point to a box in nautical miles, 0 inside it. */
function milesTo([lat, lon]: Point, box: Extent): number {
  const up = Math.max(0, box.south - lat, lat - box.north);
  const across = Math.max(0, box.west - lon, lon - box.east) * Math.cos((lat * Math.PI) / 180);
  return 60 * Math.hypot(up, across);
}

export interface PortArea {
  bounds: LatLngBoundsLiteral;
  /**
   * The charted anchorages in the area. An empty list means that NOAA charts none there.
   * Undefined means not known: the file is still loading, or it failed.
   */
  anchorages: Anchorage[] | undefined;
}

/**
 * What the map of a port shows: the port and its ships (`points`), the anchorages within 10
 * nautical miles of one of them, and 5% on each side. At least 12 nautical miles high, and
 * between 0.70 and 0.90 as high as wide.
 */
export function portArea(points: readonly Point[], chart?: Pick<Chart, 'anchorages'>): PortArea {
  const areas = (chart?.anchorages ?? []).map((anchorage) => ({ anchorage, extent: extentOf(anchorage.shape.flat(2)) }));
  const near = areas.filter(({ extent }) => points.some((point) => milesTo(point, extent) <= NEAR));
  const { south, north, west, east } = extentOf([...points, ...near.flatMap(({ extent }) => corners(extent))]);
  const lat = (south + north) / 2;
  const lon = (west + east) / 2;
  const narrowing = Math.cos((lat * Math.PI) / 180);
  let width = (east - west) * narrowing * 1.1;
  let height = Math.max((north - south) * 1.1, LEAST_HEIGHT / 60);
  height = Math.max(height, 0.7 * width);
  width = Math.max(width, height / 0.9);
  const half = width / 2 / narrowing;
  const box = { south: lat - height / 2, north: lat + height / 2, west: lon - half, east: lon + half };
  const inside = ({ extent }: { extent: Extent }) =>
    extent.south < box.north && extent.north > box.south && extent.west < box.east && extent.east > box.west;
  return {
    bounds: corners(box),
    anchorages: chart && areas.filter(inside).map(({ anchorage }) => anchorage),
  };
}

/** `portArea` with the file of the port. The area may grow when the file arrives. */
export function usePortArea(port: string, points: readonly Point[]): PortArea {
  return portArea(points, useChart(port).data);
}

/** The slug of a port from its display name, as `slugify` in dockwise.ports.registry makes it. */
export function slugOf(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
