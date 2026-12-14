import { STATUS_LEVELS, statusMeta, type StatusShape } from '../lib/display';

function shapeElement(shape: StatusShape, size: number, attrs: string): string {
  const c = size / 2;
  switch (shape) {
    case 'circle':
      return `<circle cx="${c}" cy="${c}" r="${c - 2}" ${attrs}/>`;
    case 'triangle':
      return `<path d="M${c} 1.5 L${size - 1.5} ${size - 2} H1.5 Z" ${attrs}/>`;
    case 'diamond':
      return `<path d="M${c} 1.2 L${size - 1.2} ${c} L${c} ${size - 1.2} L1.2 ${c} Z" ${attrs}/>`;
    case 'ring':
    default:
      return `<circle cx="${c}" cy="${c}" r="${c - 2.5}" ${attrs}/>`;
  }
}

/**
 * SVG markup for a status shape. Built only from fixed shapes, colours from the display
 * module and numbers, never from API text, so it is safe to inject. `halo` adds a white
 * ring so the mark stays legible on a map.
 */
export function shapeSvg(shape: StatusShape, color: string, size: number, opts: { halo?: boolean } = {}): string {
  const parts: string[] = [];
  if (opts.halo) {
    parts.push(shapeElement(shape, size, 'fill="none" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"'));
  }
  parts.push(
    shape === 'ring'
      ? shapeElement(shape, size, `fill="#ffffff" stroke="${color}" stroke-width="2" stroke-dasharray="3 2"`)
      : shapeElement(shape, size, `fill="${color}" stroke="#2b2b2b" stroke-opacity="0.75" stroke-width="1" stroke-linejoin="round"`),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}

export function StatusIcon({ shape, color, size = 14 }: { shape: StatusShape; color: string; size?: number }) {
  return <span className="status-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: shapeSvg(shape, color, size) }} />;
}

interface StatusBadgeProps {
  status: string | null | undefined;
  monitored?: boolean;
  large?: boolean;
}

/** Status as shape and word (and colour). The word is always there. */
export function StatusBadge({ status, monitored = true, large = false }: StatusBadgeProps) {
  const meta = statusMeta(status, monitored);
  return (
    <span className={`status-badge status-${meta.key}${large ? ' status-badge-lg' : ''}`} title={meta.description}>
      <StatusIcon shape={meta.shape} color={meta.color} size={large ? 18 : 14} />
      <span className="status-label">{meta.label}</span>
    </span>
  );
}

/** Legend for the three status levels, with the rule each one stands for. */
export function StatusLegend({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={`status-legend${compact ? ' compact' : ''}`} aria-label="Status levels">
      {STATUS_LEVELS.map((level) => {
        const meta = statusMeta(level);
        return (
          <li key={level}>
            <StatusIcon shape={meta.shape} color={meta.color} />
            <span>
              <strong>{meta.label}</strong>
              {compact ? null : <span className="legend-note"> {meta.description}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
