/** Which ports of the national map get a name, and where it stands. By rule, so for any date and any zoom. */
import type { Reach } from './portMarkers';

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Labelled {
  slug: string;
  /** Position of the port on the map, in px. */
  x: number;
  y: number;
  reach: Reach;
  radius: number;
  /** Status Elevated or High: no name may cover the mark, however small it is. */
  raised?: boolean;
  /** Width of the text. */
  width: number;
}

export interface PlacedLabel {
  slug: string;
  /** Which part of the text stands at (dx, dy): its left end, its middle or its right end. */
  anchor: 'start' | 'middle' | 'end';
  /** The upper edge of the text, from the position of the port. */
  dx: number;
  dy: number;
}

export const LABEL_HEIGHT = 16;
/** From a mark to its name. Above and below, the line already has 3 px of room of its own. */
const GAP = 6;
const GAP_UPRIGHT = 3;
/** Between two names, and from a name to the edge of the map. */
const APART = 3;
const EDGE = 4;
/** A name may cover marks up to this radius, if their status is Normal. */
const SMALL_MARK = 5;

const meets = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const grow = (box: Box, by: number): Box => ({ left: box.left - by, top: box.top - by, right: box.right + by, bottom: box.bottom + by });

/** How many names the first view gets, by the width of the map. */
export function firstViewNames(width: number): number {
  return width > 1000 ? 9 : width > 760 ? 7 : width > 620 ? 5 : 3;
}

/** Narrow and wide letters of the medium weight, as parts of the font size. The others are in between. */
const letter = (c: string) => (/[ijl.,:;'’|]/.test(c) ? 0.29 : /[ frtI()-]/.test(c) ? 0.38 : /[mwMW]/.test(c) ? 0.88 : /[A-Z]/.test(c) ? 0.68 : 0.59);

/** About how wide a text is, in px. Close enough to keep names apart, and the same everywhere. */
export function textWidth(text: string, size: number): number {
  let sum = 0;
  for (const c of text) sum += letter(c);
  return Math.ceil(sum * size);
}

/**
 * Places for the names, in the order of `ports` (longest queue first). Each name takes the
 * first of right, left, above and below where it covers no other name, no mark that is large
 * or raised and nothing in `taken`, and stays on the map. If one of these places covers no other mark
 * either, it goes before the others. A port without a place gets no name.
 */
export function placeLabels(
  ports: readonly Labelled[],
  { width, height, limit = Infinity, taken = [] }: { width: number; height: number; limit?: number; taken?: readonly Box[] },
): PlacedLabel[] {
  const marks = ports.map(({ slug, x, y, reach, radius, raised = false }) => ({
    slug,
    clear: raised || radius > SMALL_MARK,
    box: { left: x - reach.side, right: x + reach.side, top: y - reach.top, bottom: y + reach.bottom },
  }));
  const names: Box[] = [];
  const placed: PlacedLabel[] = [];
  for (const { slug, x, y, reach, width: text } of ports) {
    if (placed.length >= limit) break;
    if (x < 0 || y < 0 || x > width || y > height) continue;
    const middle = (reach.bottom - reach.top - LABEL_HEIGHT) / 2;
    // Near the side of the map, a name above or below its mark moves in as far as it must.
    const inward = Math.max(0, EDGE + text / 2 - x) - Math.max(0, x + text / 2 - (width - EDGE));
    const places: Omit<PlacedLabel, 'slug'>[] = [
      { anchor: 'start', dx: reach.side + GAP, dy: middle },
      { anchor: 'end', dx: -reach.side - GAP, dy: middle },
      { anchor: 'middle', dx: inward, dy: -reach.top - GAP_UPRIGHT - LABEL_HEIGHT },
      { anchor: 'middle', dx: inward, dy: reach.bottom + GAP_UPRIGHT },
    ];
    const boxOf = ({ anchor, dx, dy }: Omit<PlacedLabel, 'slug'>): Box => {
      const left = x + dx - (anchor === 'start' ? 0 : anchor === 'end' ? text : text / 2);
      return { left, top: y + dy, right: left + text, bottom: y + dy + LABEL_HEIGHT };
    };
    const covers = (place: Omit<PlacedLabel, 'slug'>, clear: boolean) =>
      marks.some((mark) => mark.slug !== slug && mark.clear === clear && meets(mark.box, boxOf(place)));
    const open = places.filter((place) => {
      const box = boxOf(place);
      return (
        box.left >= EDGE &&
        box.top >= EDGE &&
        box.right <= width - EDGE &&
        box.bottom <= height - EDGE &&
        !names.some((name) => meets(grow(name, APART), box)) &&
        !covers(place, true) &&
        !taken.some((other) => meets(other, box))
      );
    });
    const free = open.find((place) => !covers(place, false)) ?? open[0];
    if (!free) continue;
    names.push(boxOf(free));
    placed.push({ slug, ...free });
  }
  return placed;
}
