import L from 'leaflet';
import { SERIES, STATUS } from '../../lib/display';

export const VESSEL_STYLE = {
  waiting: { label: 'Waiting', color: SERIES.waiting, shape: 'circle' as const },
  berth: { label: 'At berth', color: SERIES.atBerth, shape: 'square' as const },
  // Waiting for over 30 days: laid up rather than queueing, and not in the daily counts.
  idle: { label: 'Idle (over 30 days)', color: STATUS.unmonitored.color, shape: 'ring' as const },
};

export function vesselStyle(state: string) {
  return state === 'berth' ? VESSEL_STYLE.berth : state === 'idle' ? VESSEL_STYLE.idle : VESSEL_STYLE.waiting;
}

/** Inline SVG for a vessel mark: circle for waiting, ring for idle, square for at berth. Fixed markup only. */
export function vesselSvg(state: string, size = 12): string {
  const style = vesselStyle(state);
  const c = size / 2;
  const body =
    style.shape === 'circle'
      ? `<circle cx="${c}" cy="${c}" r="${c - 1.5}" fill="${style.color}" stroke="#ffffff" stroke-width="1.5"/>`
      : style.shape === 'ring'
      ? `<circle cx="${c}" cy="${c}" r="${c - 2}" fill="#ffffff" stroke="${style.color}" stroke-width="2"/>`
      : `<rect x="1.5" y="1.5" width="${size - 3}" height="${size - 3}" rx="1" fill="${style.color}" stroke="#ffffff" stroke-width="1.5"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true" focusable="false">${body}</svg>`;
}

export function vesselIcon(state: string): L.DivIcon {
  const size = 14;
  return L.divIcon({
    className: 'map-marker',
    html: `<span class="map-marker-shape" style="width:${size + 6}px;height:${size + 6}px">${vesselSvg(state, size)}</span>`,
    iconSize: [size + 6, size + 6],
    iconAnchor: [(size + 6) / 2, (size + 6) / 2],
    popupAnchor: [0, -size / 2],
  });
}
