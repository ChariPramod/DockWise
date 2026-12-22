import type { LatLngBoundsLiteral, Map as LeafletMap } from 'leaflet';
import { useEffect, useMemo, useState } from 'react';
import { useMap } from 'react-leaflet';
import type { Vessel } from '../../api/types';
import { ChartMap } from '../../components/maps/BaseMap';
import { PlaceNames, ScaleBar } from '../../components/maps/ChartParts';
import { useMapWidth } from '../../components/maps/mapView';
import { PLACES, type PlaceName } from '../../components/maps/places';
import { ShipMarks } from '../../components/maps/ShipMarks';
import { countShips, hasPosition } from '../../components/maps/vesselMarkers';
import { formatDate } from '../../lib/display';
import { HeroKey } from './HeroKey';

const { houston: HOUSTON } = PLACES;

/** The part of the chart around the anchorages, for the strip under the text. */
const STRIP: { bounds: LatLngBoundsLiteral; names: readonly PlaceName[] } = {
  bounds: [
    [28.931, -94.972],
    [29.501, -94.256],
  ],
  names: [
    { text: 'Galveston', lat: 29.21, lon: -94.832, kind: 'port', onWater: true },
    { text: ['Galveston', 'Entrance', 'anchorages'], lat: 29.218, lon: -94.417, anchor: 'start', kind: 'anchorage' },
  ],
};

/** "2026-09-30 23:00:00" reads "at 23:00 UTC on Sep 30, 2026". */
function atHour(hour: string | null): string | null {
  const date = formatDate(hour);
  const time = /[T ](\d{2}:\d{2})/.exec(hour ?? '')?.[1];
  return date && (time ? `at ${time} UTC on ${date}` : `on ${date}`);
}

function MapHandle({ onMap }: { onMap: (map: LeafletMap | null) => void }) {
  const map = useMap();
  useEffect(() => {
    onMap(map);
    return () => onMap(null);
  }, [map, onMap]);
  return null;
}

interface HeroMapProps {
  vessels: readonly Vessel[];
  /** `as_of_hour` of the answer: the hour the positions are from. */
  hour: string | null;
  /** Beside the text, not under it. */
  beside: boolean;
}

/**
 * The waters off Houston in the last hour of the data, as a picture. The count is that of the
 * dots on it, with their hour: the other figures of the page are averages of the day.
 */
export function HeroMap({ vessels, hour, beside }: HeroMapProps) {
  const [map, setMap] = useState<LeafletMap | null>(null);
  useMapWidth(map); // Draws again after a new size, which shows more or less.
  const ships = useMemo(() => vessels.filter(hasPosition), [vessels]);
  const counts = countShips(ships);
  const { waiting, berth } = counts;
  const { bounds, names } = beside && HOUSTON ? HOUSTON : STRIP;
  const berths = beside || (map !== null && ships.some(({ state, lat, lon }) => state === 'berth' && map.getBounds().contains([lat, lon])));
  const label =
    ships.length > 0
      ? `Map of the waters off Houston with ${waiting} ${waiting === 1 ? 'ship' : 'ships'} waiting and ${berth} at berth`
      : 'Map of the waters off Houston';
  return (
    <>
      <div className="hero-map">
        <div className="hero-chart" role="region" aria-label={label}>
          <ChartMap bounds={bounds} port="houston" padding={0} still>
            <MapHandle onMap={setMap} />
            <PlaceNames names={names} />
            <ShipMarks vessels={ships} size="md" />
            {/* The strip is short and shows a wide area: 10 miles say more there than 5. */}
            <ScaleBar part={beside ? undefined : 1 / 3} />
          </ChartMap>
        </div>
        <div className="hero-stage">
          {ships.length > 0 ? (
            <p className="hero-count">
              <span className="hero-count-figure">{waiting.toLocaleString('en-US')}</span>{' '}
              <span>{waiting === 1 ? 'ship' : 'ships'} waiting for Houston</span> <span>{atHour(hour)}</span>
            </p>
          ) : (
            <p className="hero-count">The data has no ship positions for Houston.</p>
          )}
        </div>
      </div>
      <HeroKey counts={counts} beside={beside} berths={berths} />
    </>
  );
}
