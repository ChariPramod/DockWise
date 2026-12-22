import type { Point } from './chart';

function inRing([lat, lon]: Point, ring: readonly Point[]): boolean {
  let inside = false;
  let before = ring[ring.length - 1];
  for (const point of ring) {
    if (before && point[0] > lat !== before[0] > lat) {
      const crossing = point[1] + ((lat - point[0]) / (before[0] - point[0])) * (before[1] - point[1]);
      if (lon < crossing) inside = !inside;
    }
    before = point;
  }
  return inside;
}

/** Whether a position lies on the land of a map file. A lake or a channel in it is a second ring, so not land. */
export function isOnLand(point: Point, land: readonly Point[][][]): boolean {
  return land.some((polygon) => polygon.reduce((inside, ring) => inside !== inRing(point, ring), false));
}
