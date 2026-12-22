/** What stands beside the marks of the national map: the counts, the size scale and the ports off the map. */
import type { PortSummary } from '../../api/types';
import { formatCount, MISSING_REASON, type StatusKey } from '../../lib/display';
import { Num } from '../Num';
import { StatusBadge, StatusIcon } from '../StatusBadge';
import { markRadius } from './portMarkers';
import { portMeta, type LocatedPort } from './portWords';

const KEY_ORDER: readonly StatusKey[] = ['normal', 'elevated', 'high', 'none'];

/** The key of the marks, with how many ports have each status. */
export function StatusCounts({ ports, small }: { ports: readonly PortSummary[]; small: boolean }) {
  const counts = new Map<StatusKey, number>();
  for (const port of ports) {
    const { key } = portMeta(port);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const shown = KEY_ORDER.filter((key) => counts.has(key));
  return (
    <ul className="port-map-key" aria-label="Ports on the map by status">
      {shown.map((key, i) => {
        const count = counts.get(key) ?? 0;
        return (
          <li key={key}>
            <StatusBadge status={key} size={small ? 'sm' : 'md'} note={i === 0 ? `${count} ${count === 1 ? 'port' : 'ports'}` : count} />
          </li>
        );
      })}
    </ul>
  );
}

const SCALE = [50, 20, 5] as const;
/** From one number of the scale to the next, in px. */
const LINE = 16;

/** Three rings that stand on one point, drawn as large as the marks of a map this wide. */
export function SizeScale({ width }: { width: number }) {
  const [largest] = SCALE;
  const most = markRadius(largest, width);
  const height = Math.max(2 * most, LINE * (SCALE.length - 1) + 4) + 12;
  const foot = height - 2;
  const middle = most + 1;
  const elbow = middle + most + 6;
  const text = elbow + 12;
  const first = Math.min(foot - 2 * most, foot - LINE * (SCALE.length - 1) - 4);
  return (
    <figure className="size-scale" aria-label={`Size of the marks: ${SCALE.join(', ')} ships waiting`}>
      <figcaption>Ships waiting</figcaption>
      <svg width={text + 20} height={height} aria-hidden="true" focusable="false">
        {SCALE.map((ships, i) => {
          const radius = markRadius(ships, width);
          const top = foot - 2 * radius;
          const y = first + i * LINE;
          return (
            <g key={ships}>
              <circle cx={middle} cy={foot - radius} r={radius} />
              <path d={`M${middle} ${top}H${middle + radius * 0.6}L${elbow} ${y}H${text - 4}`} />
              <text x={text} y={y + 4}>
                {ships}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** Ports that the first view does not show, with their figures: "Hawaii, off this map". */
export function OffMapNote({ ports }: { ports: readonly LocatedPort[] }) {
  if (ports.length === 0) return null;
  const regions = [...new Set(ports.map((port) => port.region))];
  return (
    <div className="off-map">
      <p>{regions.join(' and ')}, off this map</p>
      <ul>
        {ports.map((port) => (
          <li key={port.slug}>
            <StatusIcon shape={portMeta(port).shape} color={portMeta(port).color} size={10} />
            <span className="off-map-name">{port.port}</span> <Num waiting value={port.waiting} missing={MISSING_REASON.waiting} />
            <span className="visually-hidden">
              {formatCount(port.waiting) === null ? '' : ' ships waiting'}, {portMeta(port).label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
