import { useEffect, useMemo } from 'react';
import { Marker, useMap, useMapEvents } from 'react-leaflet';
import type { Vessel } from '../../api/types';
import { SMALL_MAP, useMapWidth } from './mapView';
import { hasPosition, ringIcon, shipIcon, shipState, type LocatedShip, type MarkSize } from './vesselMarkers';

/** How far from the middle of a mark a press still counts, in px. */
const REACH = { md: 12, sm: 22 } as const;
/** Waiting ships lie on top, ships at berth below. Within a state the further south is higher. */
const LAYER = { berth: 0, idle: 10_000, waiting: 20_000 } as const;

/** Presses and pointer: marks lie on each other, so the nearest one counts, not the one on top. */
function PickShip({ ships, reach, onOpen }: { ships: readonly LocatedShip[]; reach: number; onOpen: (ship: LocatedShip | null) => void }) {
  const map = useMap();
  const nearest = (x: number, y: number): LocatedShip | null => {
    let best: LocatedShip | null = null;
    let least = reach;
    for (const ship of ships) {
      const at = map.latLngToContainerPoint([ship.lat, ship.lon]);
      const distance = Math.hypot(at.x - x, at.y - y);
      if (distance <= least) {
        best = ship;
        least = distance;
      }
    }
    return best;
  };
  const point = (over: boolean) => map.getContainer().classList.toggle('is-over-mark', over);
  useMapEvents({
    click: ({ containerPoint: { x, y } }) => onOpen(nearest(x, y)),
    mousemove: ({ containerPoint: { x, y } }) => void point(nearest(x, y) !== null),
    mouseout: () => void point(false),
  });
  useEffect(() => () => void map.getContainer().classList.remove('is-over-mark'), [map]);
  return null;
}

interface ShipMarksProps {
  /** Ships without a position are left out. */
  vessels: readonly Vessel[];
  /** `sm` for a map under 490px wide. Default: by the width of the map. */
  size?: MarkSize;
  /** Makes the marks open: called with the ship nearest to a press, or null for a press beside them all. */
  onOpen?: (ship: LocatedShip | null) => void;
  /** The ship that is open. It gets a ring. */
  open?: Vessel | null;
}

/**
 * The ships of a port as marks, inside a <ChartMap>. Magenta dots wait, teal squares are at
 * berth, grey rings are idle. They are a picture for screen readers and no stops for the
 * keyboard, so give the map around it a label with the counts, and a list where they open.
 */
export function ShipMarks({ vessels, size, onOpen, open }: ShipMarksProps) {
  const width = useMapWidth(useMap());
  const look = size ?? (width !== null && width < SMALL_MAP ? 'sm' : 'md');
  const ships = useMemo(() => vessels.filter(hasPosition), [vessels]);
  const icons = useMemo(
    () => ({ waiting: shipIcon('waiting', look), idle: shipIcon('idle', look), berth: shipIcon('berth', look), ring: ringIcon(look) }),
    [look],
  );
  return (
    <>
      {ships.map((ship) => {
        const state = shipState(ship.state);
        return (
          <Marker
            key={`${ship.mmsi}-${ship.state}`}
            position={[ship.lat, ship.lon]}
            icon={icons[state]}
            zIndexOffset={LAYER[state]}
            interactive={false}
            keyboard={false}
          />
        );
      })}
      {open && hasPosition(open) ? (
        <Marker position={[open.lat, open.lon]} icon={icons.ring} zIndexOffset={30_000} interactive={false} keyboard={false} />
      ) : null}
      {onOpen ? <PickShip ships={ships} reach={REACH[look]} onOpen={onOpen} /> : null}
    </>
  );
}
