import type { Vessel, VesselsResponse } from '../../api/types';
import { LegendKey } from '../../components/charts/common';
import { formatWaited, hasEstimates, shipTitle, whyNoEstimate } from '../../components/maps/shipWords';
import { SHIP_STATES, shipState } from '../../components/maps/vesselMarkers';
import { Missing } from '../../components/Num';
import { compareNullable, formatProbability } from '../../lib/display';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';

const ORDER = { waiting: 0, idle: 1, berth: 2 } as const;

/** Waiting ships first, the longest wait on top, then idle ones, then those at berth. */
function inOrder(items: readonly Vessel[]): Vessel[] {
  return [...items].sort(
    (a, b) =>
      ORDER[shipState(a.state)] - ORDER[shipState(b.state)] ||
      compareNullable(a.waited_hours, b.waited_hours, -1) ||
      compareNullable(a.name, b.name, 1),
  );
}

function ShipStateLabel({ ship }: { ship: Vessel }) {
  const { label, color, kind } = SHIP_STATES[shipState(ship.state)];
  return (
    <span className="ship-state">
      <LegendKey item={{ color, kind }} />
      {label}
    </span>
  );
}

function Waited({ ship }: { ship: Vessel }) {
  const state = shipState(ship.state);
  return formatWaited(ship.waited_hours) ?? <Missing reason={state === 'waiting' ? undefined : SHIP_STATES[state].label.toLowerCase()} />;
}

/** The chance, or a dash with the reason beside it. A ship that does not wait has none to give. */
function Chance({ ship }: { ship: Vessel }) {
  const state = shipState(ship.state);
  const chance = formatProbability(ship.p_berth_24h);
  if (chance !== null) return chance;
  if (state !== 'waiting') return <Missing reason={SHIP_STATES[state].label.toLowerCase()} />;
  const reason = whyNoEstimate(ship.no_estimate_reason).split('.')[0];
  return (
    <span className="ship-no-chance">
      <Missing />
      <span>{reason}</span>
    </span>
  );
}

const CHANCE = 'Chance of a berth within 24 hours';

/** Every ship of the last hour, with its name and number. The map shows neither. */
export function ShipList({ data, portName, id }: { data: VesselsResponse; portName: string; id: string }) {
  const stacked = useMediaQuery(PHONE);
  const ships = inOrder(data.items);
  // Waits and chances are there only when the snapshot has the estimate.
  const estimates = hasEstimates(ships);
  const label = `Ships at ${portName} in the last hour of the data`;
  const name = (ship: Vessel) => ship.name ?? <span className="muted">Unnamed</span>;
  return (
    <div id={id} className="ship-list" role="region" aria-label={label} tabIndex={0}>
      {stacked ? (
        <ul className="ship-rows">
          {ships.map((ship) => (
            <li key={`${ship.mmsi}-${ship.state}`}>
              <p className="ship-row-head">
                <strong>{shipTitle(ship)}</strong>
                <ShipStateLabel ship={ship} />
              </p>
              <p>{name(ship)}</p>
              <dl>
                {estimates && shipState(ship.state) === 'waiting' ? (
                  <>
                    <div>
                      <dt>Waited so far</dt>
                      <dd>
                        <Waited ship={ship} />
                      </dd>
                    </div>
                    <div>
                      <dt>{CHANCE}</dt>
                      <dd>
                        <Chance ship={ship} />
                      </dd>
                    </div>
                  </>
                ) : null}
                <div>
                  <dt>MMSI</dt>
                  <dd>{ship.mmsi}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <table className="data-table compact">
          <caption className="visually-hidden">{label}, waiting ships first</caption>
          <thead>
            <tr>
              <th scope="col">State</th>
              <th scope="col">Ship</th>
              <th scope="col">Name</th>
              {estimates ? (
                <>
                  <th scope="col" className="num-cell">
                    Waited so far
                  </th>
                  <th scope="col">{CHANCE}</th>
                </>
              ) : null}
              <th scope="col" className="num-cell">
                MMSI
              </th>
            </tr>
          </thead>
          <tbody>
            {ships.map((ship) => (
              <tr key={`${ship.mmsi}-${ship.state}`}>
                <td>
                  <ShipStateLabel ship={ship} />
                </td>
                <td>{shipTitle(ship)}</td>
                <th scope="row">{name(ship)}</th>
                {estimates ? (
                  <>
                    <td className="num-cell">
                      <Waited ship={ship} />
                    </td>
                    <td>
                      <Chance ship={ship} />
                    </td>
                  </>
                ) : null}
                <td className="num-cell">{ship.mmsi}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
