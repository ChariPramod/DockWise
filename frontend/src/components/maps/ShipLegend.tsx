import type { Vessel } from '../../api/types';
import { formatHourUtc } from '../../lib/display';
import { LegendKey } from '../charts/common';
import { countShips, SHIP_STATES } from './vesselMarkers';

const STATE_WORDS = [
  { state: 'waiting', counted: 'waiting', plain: 'Ship waiting' },
  { state: 'berth', counted: 'at berth', plain: 'Ship at berth' },
  { state: 'idle', counted: 'idle for over 30 days', plain: 'Idle for over 30 days' },
] as const;

interface ShipLegendProps {
  /** Null while they load. */
  vessels: readonly Vessel[] | null;
  /** Whether the map can show a charted anchorage. */
  anchorage: boolean;
  /** `as_of_hour` of the answer: the hour the positions are from. */
  hour: string | null;
}

/** The key with the counts of that hour, or only the words while there are none. A state without a ship is left out. */
export function ShipLegend({ vessels, anchorage, hour }: ShipLegendProps) {
  const counts = vessels ? countShips(vessels) : null;
  const when = formatHourUtc(hour);
  return (
    <ul className="chart-legend ship-legend" aria-label="Map key">
      {STATE_WORDS.filter(({ state }) => counts === null || counts[state] > 0).map(({ state, counted, plain }) => (
        <li key={state}>
          <LegendKey item={SHIP_STATES[state]} />
          <span>{counts ? `${counts[state]} ${counted}` : plain}</span>
        </li>
      ))}
      {anchorage ? (
        <li>
          <LegendKey item={{ kind: 'anchorage', color: SHIP_STATES.waiting.color }} />
          <span>Charted anchorage</span>
        </li>
      ) : null}
      {when ? <li className="ship-legend-time">{when}</li> : null}
    </ul>
  );
}
