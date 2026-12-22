import { lazy, Suspense } from 'react';
import type { PortSummary } from '../../api/types';
import { SectionHeading } from '../../components/Headings';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Loading } from '../../components/States';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';
import { countRegions, portCount, USUAL_REGIONS } from './regions';

// Leaflet is large, and the page can be read without it.
const PortMap = lazy(() => import('../../components/maps/PortMap').then((module) => ({ default: module.PortMap })));

interface MapSectionProps {
  /** All monitored ports, or undefined while they load. */
  ports: PortSummary[] | undefined;
  /** The region that is picked, or ''. */
  region: string;
  /** How often a region was picked. Every pick brings the view back, also the same one again. */
  picks: number;
  onRegion: (region: string) => void;
  tableId: string;
}

export function MapSection({ ports, region, picks, onRegion, tableId }: MapSectionProps) {
  const phone = useMediaQuery(PHONE);
  const shown = region && ports ? ports.filter((port) => port.region === region) : ports;
  const regions = ports ? countRegions(ports) : USUAL_REGIONS.map((name) => ({ name, count: null }));
  const words = `${region || 'All regions'}${shown ? `, ${portCount(shown.length)}` : ''}`;
  const waiting = (
    <div className="map-wait">
      <Loading label="Loading the map" />
    </div>
  );
  return (
    <section id="map" className="map-section" aria-labelledby="map-title" tabIndex={-1}>
      <div className="map-section-head">
        <SectionHeading
          id="map-title"
          size="h2"
          lede="The mark is each port’s status against its own past year. The bigger it is, the more ships were waiting."
        >
          Where ships were waiting
        </SectionHeading>
        {phone ? (
          <label className="field">
            <span className="field-label">Region, for the map and the list</span>
            <select value={region} onChange={(event) => onRegion(event.target.value)}>
              <option value="">All regions{ports ? `, ${portCount(ports.length)}` : ''}</option>
              {regions.map(({ name, count }) => (
                <option key={name} value={name}>
                  {name}
                  {count === null ? '' : `, ${portCount(count)}`}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="field">
            <span className="field-label" aria-hidden="true">
              Region, for the map and the table
            </span>
            <SegmentedControl
              label="Region, for the map and the table"
              value={region}
              onChange={onRegion}
              options={[
                { value: '', label: ports ? `All ${ports.length}` : 'All' },
                ...regions.map(({ name, count }) => ({ value: name, label: count === null ? name : `${name} ${count}` })),
              ]}
            />
          </div>
        )}
        <p className="visually-hidden" role="status">
          {picks > 0 ? words : ''}
        </p>
      </div>
      {shown ? (
        <Suspense fallback={waiting}>
          <PortMap ports={shown} region={region || null} refit={picks} tableId={tableId} />
        </Suspense>
      ) : (
        waiting
      )}
    </section>
  );
}
