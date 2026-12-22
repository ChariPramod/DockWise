/** The measure of a chart: lines of latitude and longitude, and the scale in nautical miles. */

/** Minutes between two labels, and between two ticks. */
export interface GridStep {
  label: number;
  tick: number;
}
const STEPS: readonly GridStep[] = [
  { label: 20, tick: 5 },
  { label: 5, tick: 1 },
  { label: 1, tick: 1 },
];

/** All multiples of `step` from `from` to `to`, all in minutes. */
export function multiples(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let n = Math.ceil(from / step - 1e-9); n * step <= to + 1e-9; n += 1) out.push(n * step);
  return out;
}

/** A label every 20 minutes, or closer where fewer than two would show on one of the sides. */
export function gridStep(box: { south: number; north: number; west: number; east: number }): GridStep {
  const shows = ({ label }: GridStep) =>
    multiples(box.south * 60, box.north * 60, label).length >= 2 && multiples(box.west * 60, box.east * 60, label).length >= 2;
  return STEPS.find(shows) ?? { label: 1, tick: 1 };
}

/** 1780, "lat" gives "29°40′N"; -5700, "lon" gives "95°00′W". */
export function formatMinutes(minutes: number, axis: 'lat' | 'lon'): string {
  const all = Math.round(Math.abs(minutes));
  const side = axis === 'lat' ? (minutes < 0 ? 'S' : 'N') : minutes < 0 ? 'W' : 'E';
  return `${Math.floor(all / 60)}°${String(all % 60).padStart(2, '0')}′${side}`;
}

const METRES_PER_MILE = 1852;
/** Metres per px of Web Mercator at the equator, at zoom 0. */
const METRES_PER_PX = 156_543.034;
const LENGTHS = [20, 10, 5, 2, 1, 0.5] as const;

/** The longest scale that stays under a `part` of the width of the map. */
export function scaleBar(latitude: number, zoom: number, width: number, part = 1 / 4): { miles: number; px: number } {
  const mile = METRES_PER_MILE / ((METRES_PER_PX * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom);
  const miles = LENGTHS.find((n) => n * mile < width * part) ?? 0.5;
  return { miles, px: miles * mile };
}
