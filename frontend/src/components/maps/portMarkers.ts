import L from 'leaflet';
import { isMissing, type StatusMeta } from '../../lib/display';
import { shapeSvg } from '../StatusBadge';

/** Shape diameter for a port marker: area grows with ships waiting (sqrt scale). */
export function markerDiameter(waiting: number | null | undefined): number {
  if (isMissing(waiting) || waiting < 0) return 12;
  return Math.round(10 + 6 * Math.sqrt(waiting));
}

/** Hit box never smaller than 24 px, whatever the drawn size. */
const box = (diameter: number) => Math.max(24, diameter + 4);

export function portIcon(meta: StatusMeta, waiting: number | null | undefined): { icon: L.DivIcon; diameter: number } {
  const diameter = markerDiameter(waiting);
  const size = box(diameter);
  const shape = isMissing(waiting) ? 'ring' : meta.shape;
  return {
    diameter,
    icon: L.divIcon({
      className: 'map-marker',
      html: `<span class="map-marker-shape" style="width:${size}px;height:${size}px">${shapeSvg(shape, meta.color, diameter, { halo: true })}</span>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -diameter / 2],
    }),
  };
}
