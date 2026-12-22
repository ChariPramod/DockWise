import type { Point } from './chart';

const METRES_PER_DEGREE = 111_320;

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

/** How far a position on land is from the nearest water, in metres. 0 if it is not on land. */
export function metresInland(point: Point, land: readonly Point[][][]): number {
  if (!isOnLand(point, land)) return 0;
  const [lat, lon] = point;
  const east = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  let nearest = Infinity;
  for (const ring of land.flat()) {
    // In metres from the position. A ring ends where it began, so its last point comes before the first.
    const corners = ring.map(([y, x]) => ({ x: (x - lon) * east, y: (y - lat) * METRES_PER_DEGREE }));
    let a = corners[corners.length - 1];
    for (const b of corners) {
      if (!a) break;
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const along = Math.min(1, Math.max(0, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)));
      nearest = Math.min(nearest, Math.hypot(a.x + along * dx, a.y + along * dy));
      a = b;
    }
  }
  return nearest;
}
