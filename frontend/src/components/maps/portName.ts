/** Where the name of a port stands on its own map, if nobody has set it by hand in places.ts. */
export interface Spot {
  /** From the position of the port to the middle of the text, in px. */
  dx: number;
  dy: number;
  /** Whether at least half of the text stands on water. */
  onWater: boolean;
}

interface Around {
  /** Position of the port on the map, in px. */
  at: { x: number; y: number };
  text: { width: number; height: number };
  map: { width: number; height: number };
  /** Marks of ships, which the name should not cover. */
  marks: readonly { x: number; y: number }[];
  /** Corners that belong to something else: zoom buttons, the scale bar, the credit. */
  taken: readonly { left: number; top: number; right: number; bottom: number }[];
  /** Whether the map shows land at a point. Names of ports stand on land where they can. */
  onLand: (x: number, y: number) => boolean;
}

/** Distances tried, from the port to the nearest edge of its name. */
const DISTANCES = [8, 16, 28, 44, 64, 90, 120];
const DIRECTIONS = [
  [1, 0],
  [-1, 0],
  [0, -1],
  [0, 1],
  [0.7, -0.7],
  [-0.7, -0.7],
  [0.7, 0.7],
  [-0.7, 0.7],
] as const;
/** What counts as much as one px of distance: a covered ship is worse than any distance. */
const COVERED = 1000;
const OFF_LAND = 12;
/** From the text to a mark's middle, to the frame and to what is in the corners. */
const MARK = 6;
const EDGE = 8;

/** The best place around the port, or null if the port is not on the map or has no room. */
export function nameSpot({ at, text, map, marks, taken, onLand }: Around): Spot | null {
  if (at.x < 0 || at.y < 0 || at.x > map.width || at.y > map.height) return null;
  const halfW = text.width / 2;
  const halfH = text.height / 2;
  let best: Spot | null = null;
  let least = Infinity;
  for (const distance of DISTANCES) {
    for (const [right, down] of DIRECTIONS) {
      const dx = right * distance + Math.sign(right) * halfW;
      const dy = down * distance + Math.sign(down) * halfH;
      const x = at.x + dx;
      const y = at.y + dy;
      if (x - halfW < EDGE || x + halfW > map.width - EDGE || y - halfH < EDGE || y + halfH > map.height - EDGE) continue;
      if (taken.some((box) => x - halfW < box.right && x + halfW > box.left && y - halfH < box.bottom && y + halfH > box.top)) continue;
      const covered = marks.filter((mark) => Math.abs(mark.x - x) < halfW + MARK && Math.abs(mark.y - y) < halfH + MARK).length;
      const wet = [x - halfW, x, x + halfW].filter((px) => !onLand(px, y)).length;
      const cost = covered * COVERED + wet * OFF_LAND + distance;
      if (cost < least) {
        least = cost;
        best = { dx, dy, onWater: wet > 1 };
      }
    }
  }
  return best;
}
