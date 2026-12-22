import type { Vessel } from '../../api/types';
import { ChartMap } from '../../components/maps/BaseMap';
import { PlaceNames, ScaleBar } from '../../components/maps/ChartParts';
import { PLACES } from '../../components/maps/places';
import { ShipLegend } from '../../components/maps/ShipLegend';
import { ShipMarks } from '../../components/maps/ShipMarks';
import { shipMapLabel } from '../../components/maps/shipWords';
import { countShips } from '../../components/maps/vesselMarkers';

const { houston: HOUSTON } = PLACES;

/** Houston in the last hour of the data, as a picture: the port's own page has the map to move. */
export function HoustonMap({ vessels, hour }: { vessels: readonly Vessel[]; hour: string | null }) {
  if (!HOUSTON) return null;
  return (
    <>
      <div className="ship-map-frame" role="group" aria-label={shipMapLabel('Houston', countShips(vessels))}>
        <ChartMap bounds={HOUSTON.bounds} port="houston" padding={0} still>
          <PlaceNames names={HOUSTON.names} />
          <ShipMarks vessels={vessels} size="sm" />
          <ScaleBar />
        </ChartMap>
      </div>
      <ShipLegend vessels={vessels} anchorage hour={hour} />
      <p className="fine-print ship-map-note">
        Houston in the last hour of the data. This count is for one hour, so it differs from the daily average.
      </p>
    </>
  );
}
