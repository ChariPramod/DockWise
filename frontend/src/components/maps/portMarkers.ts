/** The marks of the national map: their size, their shapes, and which one a press means. */
import L from 'leaflet';
import { isMissing, type StatusMeta, type StatusShape } from '../../lib/display';
import { shapeSvg } from '../StatusBadge';

/** Under this width of the map: smaller marks and names, no notes on the map, larger press areas. */
export const NARROW_MAP = 560;
const isNarrow = (width: number) => width < NARROW_MAP;

/** The width at which the sizes below were drawn. */
const DRAWN_WIDTH = 1322;
const NO_FIGURE_SIZE = 10;

/**
 * Radius of a mark in px, on a map this wide. The area of a mark grows with the ships waiting.
 * It does not grow with the zoom, so zooming in pulls ports apart.
 */
export function markRadius(waiting: number, width: number): number {
  const unit = 2.9 * (width / DRAWN_WIDTH) ** 0.45;
  return Math.max(isNarrow(width) ? 1.7 : 2.3, unit * Math.sqrt(Math.max(0, waiting)));
}

/** How far a mark reaches from the position of its port, in px. */
export interface Reach {
  side: number;
  top: number;
  bottom: number;
}

export interface PortMark {
  shape: StatusShape;
  radius: number;
  reach: Reach;
  /** Distance from the position to the furthest corner. */
  outer: number;
}

/** For the same radius the three shapes have the same area. */
const REACH: Record<Exclude<StatusShape, 'ring'>, Reach & { outer: number }> = {
  circle: { side: 1, top: 1, bottom: 1, outer: 1 },
  triangle: { side: 1.347, top: 1.4, bottom: 0.933, outer: 1.639 },
  diamond: { side: 1.253, top: 1.253, bottom: 1.253, outer: 1.253 },
};

export function portMark(meta: StatusMeta, waiting: number | null | undefined, width: number): PortMark {
  if (isMissing(waiting) || meta.shape === 'ring') {
    const half = NO_FIGURE_SIZE / 2;
    return { shape: 'ring', radius: half, reach: { side: half, top: half, bottom: half }, outer: half };
  }
  const radius = markRadius(waiting, width);
  const { side, top, bottom, outer } = REACH[meta.shape];
  return {
    shape: meta.shape,
    radius,
    reach: { side: side * radius, top: top * radius, bottom: bottom * radius },
    outer: outer * radius,
  };
}

const n = (value: number) => Number(value.toFixed(2));

/** SVG markup of a mark around the middle of a square. Numbers, fixed shapes and colour names only, no API text. */
function markSvg({ shape, radius, reach }: PortMark, color: string, box: number, edge: number): string {
  if (shape === 'ring') return shapeSvg('ring', color, NO_FIGURE_SIZE, { halo: true });
  const { side, top, bottom } = reach;
  const d =
    shape === 'triangle'
      ? `M0 ${n(-top)}L${n(side)} ${n(bottom)}H${n(-side)}z`
      : `M0 ${n(-top)}L${n(side)} 0L0 ${n(bottom)}L${n(-side)} 0z`;
  // The edge lies outside the shape: it keeps neighbours apart and takes nothing from the mark.
  const look = `fill="${color}" stroke="var(--page)" stroke-width="${2 * edge}" stroke-linejoin="round" paint-order="stroke"`;
  const body = shape === 'circle' ? `<circle r="${n(radius)}" ${look}/>` : `<path d="${d}" ${look}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="${-box / 2} ${-box / 2} ${box} ${box}" overflow="visible" aria-hidden="true" focusable="false">${body}</svg>`;
}

const divIcon = (html: string, box: number, className = '') =>
  L.divIcon({ className: `map-marker ${className}`, html, iconSize: [box, box], iconAnchor: [box / 2, box / 2] });

/** The mark as a button of at least 24 px. */
export function portIcon(meta: StatusMeta, waiting: number | null | undefined, width: number): L.DivIcon {
  const mark = portMark(meta, waiting, width);
  const box = Math.max(24, Math.ceil(2 * mark.outer) + 4);
  const svg = markSvg(mark, meta.color, box, isNarrow(width) ? 0.75 : 1.25);
  return divIcon(`<span class="map-marker-shape" style="width:${box}px;height:${box}px">${svg}</span>`, box, 'port-mark');
}

/** From the position of the open port to the ring around its mark. */
export const ringRadius = (mark: PortMark, width: number) => mark.outer + (isNarrow(width) ? 5 : 6) + 1;

export function ringIcon(radius: number): L.DivIcon {
  const box = 2 * Math.ceil(radius) + 4;
  const c = box / 2;
  return divIcon(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" aria-hidden="true" focusable="false"><circle cx="${c}" cy="${c}" r="${n(radius)}" fill="none" stroke="var(--ink)" stroke-width="2"/></svg>`,
    box,
  );
}

export interface PlacedMark {
  slug: string;
  x: number;
  y: number;
  mark: Pick<PortMark, 'outer'>;
}

/** A mark smaller than this is easier to hit than it looks, also on top of a large one. */
const EASY = 4;

/**
 * The port that a press at (x, y) means. Marks lie on each other, and their press areas even
 * more, so the one on top is not always the right one: a press on a mark takes the smallest
 * mark there, and a press beside them all takes the nearest one within `reach`.
 */
export function pickPort(marks: readonly PlacedMark[], x: number, y: number, reach: number): string | null {
  let best: { slug: string; hit: boolean; size: number; gap: number } | null = null;
  for (const { slug, x: mx, y: my, mark } of marks) {
    const distance = Math.hypot(mx - x, my - y);
    const size = Math.max(mark.outer, EASY);
    const hit = distance <= size;
    if (!hit && distance > Math.max(reach, size)) continue;
    const gap = distance - size;
    const better = !best || (hit !== best.hit ? hit : hit ? size < best.size || (size === best.size && gap < best.gap) : gap < best.gap);
    if (better) best = { slug, hit, size, gap };
  }
  return best?.slug ?? null;
}
