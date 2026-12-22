import { useId, useState } from 'react';
import { usePortVessels } from '../../api/queries';
import type { VesselsAvailable } from '../../api/types';
import { Icon } from '../../components/Icon';
import type { Point } from '../../components/maps/chart';
import { VesselMap } from '../../components/maps/VesselMap';
import { countShips } from '../../components/maps/vesselMarkers';
import { ErrorState, Unavailable } from '../../components/States';
import { formatDate, formatHourUtc } from '../../lib/display';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { PortSection } from './PortSection';
import { ShipList } from './ShipList';

const TITLE = 'Where the ships were';

/** "49 ships were waiting and 55 were at berth", "No ship was waiting and 1 was at berth". */
function howMany(waiting: number, berth: number): string {
  const first = waiting === 0 ? 'No ship was' : waiting === 1 ? '1 ship was' : `${waiting} ships were`;
  const second = berth === 0 ? 'none was' : berth === 1 ? '1 was' : `${berth} were`;
  return `${first} waiting and ${second} at berth.`;
}

function lede({ items, as_of_hour: hour }: VesselsAvailable): string {
  const { waiting, berth } = countShips(items);
  const day = formatDate(hour);
  const time = /\d{2}:\d{2} UTC$/.exec(formatHourUtc(hour) ?? '')?.[0];
  const when = day && time ? `Positions at ${time} on ${day}, the last hour in the data.` : 'Positions in the last hour of the data.';
  return `${when} ${howMany(waiting, berth)}`;
}

interface VesselPanelProps {
  slug: string;
  portName: string;
  /** Where the port is. Undefined while that is not known. */
  at: Point | null | undefined;
}

export function VesselPanel({ slug, portName, at }: VesselPanelProps) {
  const vessels = usePortVessels(slug);
  const [listed, setListed] = useState(false);
  const listId = useId();
  const oneColumn = useMediaQuery('(max-width: 1023px)');
  const { data } = vessels;

  if (!data) {
    return (
      <PortSection title={TITLE} className="port-ships">
        {vessels.isPending ? (
          <VesselMap vessels={null} port={slug} portName={portName} at={at} hour={null} />
        ) : (
          <ErrorState error={vessels.error} title="The ship positions could not be loaded" onRetry={() => void vessels.refetch()} />
        )}
      </PortSection>
    );
  }
  // A snapshot without the ship list is not a port without ships.
  if (data.available === false) {
    return (
      <PortSection title={TITLE} className="port-ships">
        <Unavailable title="Ship positions are not published" reason={data.reason}>
          <p>This does not mean that there were no ships at {portName}.</p>
        </Unavailable>
      </PortSection>
    );
  }
  if (data.items.length === 0) {
    return (
      <PortSection title={TITLE} className="port-ships">
        <p className="port-ships-none">No ships at this port in the last hour of the data.</p>
      </PortSection>
    );
  }

  const count = data.items.length;
  const toggle = (
    <button type="button" className="arrow-link ship-list-toggle" aria-expanded={listed} aria-controls={listId} onClick={() => setListed(!listed)}>
      {listed ? 'Hide the list' : count === 1 ? 'List the ship' : `List the ${count} ships`}
      <Icon name={listed ? 'chevron-up' : 'chevron-down'} size={14} />
    </button>
  );
  return (
    <>
      <PortSection title={TITLE} lede={lede(data)} aside={oneColumn ? null : toggle} className="port-ships">
        <VesselMap vessels={data.items} port={slug} portName={portName} at={at} hour={data.as_of_hour} />
        {oneColumn ? toggle : null}
      </PortSection>
      {listed ? <ShipList id={listId} data={data} portName={portName} /> : null}
    </>
  );
}
