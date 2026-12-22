import type { LatLngBoundsLiteral, Map as LeafletMap } from 'leaflet';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMap } from 'react-leaflet';
import type { Vessel } from '../../api/types';
import { formatProbability } from '../../lib/display';
import { LegendKey } from '../charts/common';
import { Missing } from '../Num';
import { Loading } from '../States';
import { ChartMap } from './BaseMap';
import { useChart, usePortArea, type Point } from './chart';
import { Graticule, PlaceNames, PortName, ScaleBar } from './ChartParts';
import { EdgeScale } from './EdgeScale';
import { metresInland } from './land';
import { DockedCard, MapCard } from './MapCard';
import { SMALL_MAP, useMapWidth } from './mapView';
import { PLACES } from './places';
import { ShipLegend } from './ShipLegend';
import { ShipMarks } from './ShipMarks';
import { formatWaited, hasEstimates, shipMapLabel, shipTitle, whyNoEstimate } from './shipWords';
import { countShips, hasPosition, RING_RADIUS, SHIP_STATES, shipState, type LocatedShip } from './vesselMarkers';
import { ZoomButtons } from './ZoomButtons';

/** A narrower map has no room for the card of a ship beside its mark, so the card stands under it. */
const DOCK_BELOW = 600;
/** About the length of a ship. A berth less far inside the land than this looks right on the map. */
const CLEARLY_INLAND_M = 250;

/** The state of one ship and, while it waits, how long it has and what its chance is. */
function ShipFacts({ ship, estimates }: { ship: Vessel; estimates: boolean }) {
  const state = shipState(ship.state);
  const { label, color, kind } = SHIP_STATES[state];
  const waited = formatWaited(ship.waited_hours);
  const chance = formatProbability(ship.p_berth_24h);
  return (
    <>
      <p className="map-card-state">
        <LegendKey item={{ color, kind }} />
        {label}
      </p>
      {state === 'idle' ? <p className="map-card-note">Not counted as waiting.</p> : null}
      {state === 'waiting' && estimates ? (
        <dl className="map-card-facts">
          <div>
            <dt>Waited so far</dt>
            <dd>{waited ?? <Missing />}</dd>
          </div>
          <div>
            <dt>Chance of a berth within 24 hours</dt>
            <dd>{chance ?? <Missing />}</dd>
          </div>
        </dl>
      ) : null}
      {state === 'waiting' && estimates && chance === null ? <p className="map-card-note">{whyNoEstimate(ship.no_estimate_reason)}</p> : null}
    </>
  );
}

function MapHandle({ onMap }: { onMap: (map: LeafletMap | null) => void }) {
  const map = useMap();
  useEffect(() => {
    onMap(map);
    return () => onMap(null);
  }, [map, onMap]);
  return null;
}

const NOTE = 'Ships in the last hour of the data, so the counts differ from the daily averages.';
const NO_ANCHORAGE =
  'NOAA charts no anchorage near this port. A ship counts as waiting here when it stays in one small area for at least 2 hours.';

function missingPositions(count: number): string {
  return count === 1 ? '1 ship has no position and is only in the list.' : `${count} ships have no position and are only in the list.`;
}

interface VesselMapProps {
  /** Null while they load. */
  vessels: Vessel[] | null;
  /** Slug of the port, for the coast and the anchorages around it. */
  port: string;
  portName: string;
  /**
   * Where the port itself is, so that its map shows it even if all its ships are further out.
   * Undefined while that is not known.
   */
  at: Point | null | undefined;
  /** `as_of_hour` of the answer: the hour the positions are from. */
  hour: string | null;
}

/** The chart of one port with its ships in the last hour of the data, its key and its footnote. */
export function VesselMap({ vessels, port, portName, at, hour }: VesselMapProps) {
  const [map, setMap] = useState<LeafletMap | null>(null);
  const [open, setOpen] = useState<LocatedShip | null>(null);
  const width = useMapWidth(map);
  const chart = useChart(port);
  const places = PLACES[port];
  const located = useMemo(() => (vessels ?? []).filter(hasPosition), [vessels]);
  const ships = useMemo(() => located.map((v): Point => [v.lat, v.lon]), [located]);
  const [lat, lon] = at ?? [];
  const home = useMemo((): Point | null => (lat === undefined || lon === undefined ? null : [lat, lon]), [lat, lon]);
  const area = usePortArea(port, home ? [home, ...ships] : ships);
  const land = chart.data?.land;
  const onLand = useMemo(
    () => land !== undefined && located.some((v) => v.state === 'berth' && metresInland([v.lat, v.lon], land) > CLEARLY_INLAND_M),
    [land, located],
  );
  const estimates = useMemo(() => hasEstimates(vessels ?? []), [vessels]);
  const close = useCallback(() => setOpen(null), []);

  // The area can grow with the anchorages in the file, so without a fixed one the map waits for it.
  const known = places !== undefined || (!chart.isPending && at !== undefined);
  const bounds: LatLngBoundsLiteral = places?.bounds ?? area.bounds;
  const label = shipMapLabel(portName, countShips(vessels ?? []));
  const small = width !== null && width < SMALL_MAP;
  const docked = width !== null && width < DOCK_BELOW;
  const card = open ? { title: shipTitle(open), onClose: close, children: <ShipFacts ship={open} estimates={estimates} /> } : null;
  // Without the ships it is not known what is near them.
  const none = vessels !== null && known && area.anchorages?.length === 0;
  const without = (vessels?.length ?? 0) - located.length;
  if (vessels && located.length === 0) return <p className="fine-print ship-map-note">{missingPositions(without)}</p>;

  const notes = [
    none ? NO_ANCHORAGE : NOTE,
    chart.isError ? 'No coast outline for this port.' : null,
    onLand ? 'The map misses some newer slips, so a few berths show on land.' : null,
    without > 0 ? missingPositions(without) : null,
  ];
  return (
    <div className="ship-map">
      <div className="ship-map-chart">
        {vessels && known ? (
          <div className="ship-map-frame" role="region" aria-label={label}>
            <ChartMap bounds={bounds} port={port} padding={0}>
              <MapHandle onMap={setMap} />
              <Graticule />
              {places ? <PlaceNames names={places.names} /> : home ? <PortName port={port} name={portName} at={home} ships={ships} /> : null}
              <ShipMarks vessels={located} open={open} onOpen={setOpen} />
              <ScaleBar marks={ships} />
              {card && open && !docked ? <MapCard {...card} at={[open.lat, open.lon]} ring={RING_RADIUS[small ? 'sm' : 'md']} /> : null}
            </ChartMap>
            {small ? null : <ZoomButtons map={map} />}
          </div>
        ) : (
          <div className="ship-map-frame ship-map-loading">
            <Loading label={vessels ? 'Loading the map' : 'Loading the ship positions'} />
          </div>
        )}
        {map ? <EdgeScale map={map} /> : null}
      </div>
      <div className="ship-map-foot">
        <ShipLegend vessels={vessels} anchorage={!none && !chart.isError} hour={hour} />
        {small ? <ZoomButtons map={map} below /> : null}
      </div>
      <p className="fine-print ship-map-note">{notes.filter(Boolean).join(' ')}</p>
      {card && docked ? <DockedCard {...card} /> : null}
    </div>
  );
}
