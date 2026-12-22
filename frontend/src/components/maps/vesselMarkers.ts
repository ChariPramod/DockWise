import L from 'leaflet';
import type { Vessel } from '../../api/types';
import { SERIES, STATUS } from '../../lib/display';

export type ShipState = 'waiting' | 'idle' | 'berth';

/** How each state is told on a map: `kind` is the shape, by its name in the chart legend. */
export const SHIP_STATES = {
  waiting: { label: 'Waiting', color: SERIES.waiting, kind: 'dot' },
  // Waiting for over 30 days: laid up rather than queueing, and not in the daily counts.
  idle: { label: 'Idle for over 30 days', color: STATUS.normal.color, kind: 'ring' },
  berth: { label: 'At berth', color: SERIES.atBerth, kind: 'square' },
} as const;

export function shipState(state: string): ShipState {
  return state === 'berth' || state === 'idle' ? state : 'waiting';
}

/** Ships per state in the last hour of the data. The API sends the list, not the counts. */
export function countShips(vessels: readonly Pick<Vessel, 'state'>[]): Record<ShipState, number> {
  const counts = { waiting: 0, idle: 0, berth: 0 };
  for (const { state } of vessels) counts[shipState(state)] += 1;
  return counts;
}

export type LocatedShip = Vessel & { lat: number; lon: number };

export const hasPosition = (v: Vessel): v is LocatedShip => v.lat !== null && v.lon !== null;

/** Marks for a map from 490px up, and for a smaller one. They do not grow with the ship or the zoom. */
export type MarkSize = 'md' | 'sm';

const MARKS = {
  md: { dot: 4.5, halo: 1, ring: 4, ringLine: 1.75, square: 7, outline: 1 },
  sm: { dot: 2.75, halo: 0.5, ring: 2.75, ringLine: 1.25, square: 4.5, outline: 0.6 },
} as const;

/** SVG markup for a ship: dot for waiting, ring for idle, square for at berth. Fixed shapes only, no API text. */
export function shipSvg(state: ShipState, size: MarkSize = 'md'): string {
  const { color } = SHIP_STATES[state];
  const m = MARKS[size];
  const box = 12;
  const c = box / 2;
  const body =
    state === 'waiting'
      ? `<circle cx="${c}" cy="${c}" r="${m.dot + m.halo / 2}" fill="${color}" stroke="var(--water)" stroke-width="${m.halo}"/>`
      : state === 'idle'
        ? `<circle cx="${c}" cy="${c}" r="${m.ring}" fill="var(--water)" stroke="${color}" stroke-width="${m.ringLine}"/>`
        : `<rect x="${c - m.square / 2}" y="${c - m.square / 2}" width="${m.square}" height="${m.square}" fill="${color}" stroke="var(--ink)" stroke-width="${m.outline}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" overflow="visible" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** The ring around the mark that is open. */
function ringSvg(radius: number): string {
  const box = 2 * radius + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" aria-hidden="true" focusable="false"><circle cx="${box / 2}" cy="${box / 2}" r="${radius}" fill="none" stroke="var(--ink)" stroke-width="2"/></svg>`;
}

const icon = (html: string, size: number, className: string) =>
  L.divIcon({ className: `map-marker ${className}`, html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

export const shipIcon = (state: ShipState, size: MarkSize) => icon(shipSvg(state, size), 12, `ship-mark ship-mark-${state}`);

/** From the middle of an open mark to its ring. */
export const RING_RADIUS = { md: 10, sm: 8 } as const;

export const ringIcon = (size: MarkSize) => icon(ringSvg(RING_RADIUS[size]), 2 * RING_RADIUS[size] + 4, 'ship-ring');
