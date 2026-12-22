import { lazy, Suspense } from 'react';
import { useModels, usePortVessels } from '../../api/queries';
import type { StatusLevel } from '../../api/types';
import { ErrorState, Loading } from '../../components/States';
import { StatusIcon } from '../../components/StatusBadge';
import { STATUS, STATUS_LEVELS } from '../../lib/display';
import { METHOD_SECTIONS } from '../../lib/site';
import { countingRules, type CountingRules } from './countingRules';
import { MethodSection } from './MethodSection';

// Leaflet is large, and only this one picture needs it.
const HoustonMap = lazy(() => import('./HoustonMap').then((module) => ({ default: module.HoustonMap })));

/** The rules of docs/ARCHITECTURE.md, "Labels", in plain words. All four must hold. */
const tests = (rule: CountingRules) => [
  {
    title: 'It is standing still.',
    text: `Its median speed in the hour is ${rule.still_kn} knots or less, inside an anchorage on the NOAA charts. A drifting ship counts too, at ${rule.loiter_kn} knots or less, if it moves no more than ${rule.loiter_nm_per_hour} nautical miles an hour over the 2 hours on either side.`,
  },
  {
    title: 'It is near a port.',
    text: 'The port is within 60 nautical miles. Where several are, the ship goes to one by distance and by how often ships of its class call there.',
  },
  {
    title: 'It is not at a berth.',
    text: `A ship is at berth when it stands still within ${rule.berth_dock_m}\u00a0m of a listed dock, or stands still and reports that it is moored. Inside a charted anchorage “moored” does not count, and a dock does not either if the ship reports that it is at anchor.`,
  },
  {
    title: 'It is large enough and still queueing.',
    text: `Ships that report a length under ${rule.min_length_m}\u00a0m are left out. A ship that has waited over ${rule.max_wait_days} days is idle, and is left out too.`,
  },
];

const STATUS_RULES: Record<StatusLevel, string> = {
  normal: 'Every other day, usually below the 75th percentile of the port’s own past year.',
  elevated: 'At or above the 75th percentile, with at least 1 ship waiting.',
  high: 'At or above the 90th percentile, with at least 2 ships waiting.',
};

/** The rules at work: one port with its ships in one hour. Without a list of ships there is none. */
function Example() {
  const ships = usePortVessels('houston');
  const { data } = ships;
  if (data && (data.available === false || data.items.length === 0)) return null;
  const waiting = (
    <div className="ship-map-frame ship-map-loading">
      <Loading label="Loading the ships at Houston" />
    </div>
  );
  return (
    <div className="ship-map waiting-map">
      {data ? (
        <Suspense fallback={waiting}>
          <HoustonMap vessels={data.items} hour={data.as_of_hour} />
        </Suspense>
      ) : ships.isPending ? (
        waiting
      ) : (
        <ErrorState error={ships.error} title="The ships at Houston could not be loaded" onRetry={() => void ships.refetch()} />
      )}
    </div>
  );
}

export function WhenWaiting() {
  const models = useModels();
  return (
    <MethodSection
      id={METHOD_SECTIONS.waiting}
      lede="Each hour, every cargo ship and tanker is placed by its reported position and speed. It counts as waiting when all four of these hold."
    >
      <div className="waiting-rules">
        <ol className="waiting-tests">
          {tests(countingRules(models.data?.cards.labels)).map(({ title, text }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        <Example />
      </div>
      <p className="waiting-daily">
        The daily figure is the average over 24 hours, so 3.5 means three or four ships at a time. A port’s status compares that figure with its own
        past year.
      </p>
      <ul className="status-rules" aria-label="Status levels">
        {STATUS_LEVELS.map((level) => (
          <li key={level}>
            <h3>
              <StatusIcon shape={STATUS[level].shape} color={STATUS[level].color} />
              {STATUS[level].label}
            </h3>
            <p>{STATUS_RULES[level]}</p>
          </li>
        ))}
      </ul>
    </MethodSection>
  );
}
