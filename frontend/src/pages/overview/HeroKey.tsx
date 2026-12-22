import { LegendKey, type LegendItem } from '../../components/charts/common';
import { SERIES, STATUS } from '../../lib/display';

export type ShipCounts = Record<'waiting' | 'berth' | 'idle', number>;

/** Marks as on the map, which this file does not import: the key shows before Leaflet has loaded. */
const STATES = [
  { state: 'waiting', plain: 'Ship waiting', counted: 'waiting', color: SERIES.waiting, kind: 'dot' },
  { state: 'berth', plain: 'Ship at berth', counted: 'at berth', color: SERIES.atBerth, kind: 'square' },
  { state: 'idle', plain: 'Idle for over 30 days', counted: 'idle for over 30 days', color: STATUS.normal.color, kind: 'ring' },
] as const;
const ANCHORAGE: LegendItem = { label: 'Charted anchorage', color: SERIES.waiting, kind: 'anchorage' };

interface HeroKeyProps {
  /** Ships in the list by state. Null while they load. */
  counts: ShipCounts | null;
  /** Beside the text the map shows all of them, so the key counts them. The strip under it shows a part. */
  beside: boolean;
  /** Whether a ship at berth is in sight. */
  berths: boolean;
}

/** The key of the map in the hero. A mark that is not on the map is left out. */
export function HeroKey({ counts, beside, berths }: HeroKeyProps) {
  const items = STATES.filter(({ state }) => (counts === null || counts[state] > 0) && (state !== 'berth' || berths)).map(
    ({ state, plain, counted, color, kind }): LegendItem => ({ label: beside && counts ? `${counts[state]} ${counted}` : plain, color, kind }),
  );
  // The anchorage comes last in a row, and second on a phone, where the longest entry gets a line of its own.
  items.splice(beside ? items.length : Math.min(1, items.length), 0, ANCHORAGE);
  return (
    <ul className="chart-legend hero-key" aria-label="Map key">
      {items.map((item) => (
        <li key={item.label}>
          <LegendKey item={item} />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
