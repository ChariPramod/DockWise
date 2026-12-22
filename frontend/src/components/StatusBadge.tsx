import type { ReactNode } from 'react';
import { STATUS_LEVELS, statusMeta, type StatusShape } from '../lib/display';
import { cx } from '../lib/misc';

/** The status shapes on a 24 grid, drawn to look equally large. */
const SHAPES: Record<StatusShape, string> = {
  circle: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0z',
  triangle: 'M12 1.6L23.4 21.4H0.6z',
  diamond: 'M12 1.35L22.65 12L12 22.65L1.35 12z',
  ring: 'M4.5 12a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0-15 0z',
};

/**
 * SVG markup for a status shape. Built only from fixed shapes, colours from the display
 * module and numbers, never from API text, so it is safe to inject. `halo` adds a 1.5px
 * ring in the page colour so the mark stays legible on a map.
 */
export function shapeSvg(shape: StatusShape, color: string, size: number, opts: { halo?: boolean } = {}): string {
  const d = SHAPES[shape];
  const halo = opts.halo
    ? `<path d="${d}" fill="none" stroke="var(--page)" stroke-width="${72 / size}" stroke-linejoin="round"/>`
    : '';
  const mark =
    shape === 'ring'
      ? `<path d="${d}" fill="${opts.halo ? 'var(--page)' : 'none'}" stroke="${color}" stroke-width="2.5" stroke-dasharray="4.4 3.45"/>`
      : `<path d="${d}" fill="${color}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" overflow="visible" aria-hidden="true" focusable="false">${halo}${mark}</svg>`;
}

export function StatusIcon({ shape, color, size = 14 }: { shape: StatusShape; color: string; size?: number }) {
  return <span className="status-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: shapeSvg(shape, color, size) }} />;
}

const MARK_SIZE = { sm: 10, md: 14, lg: 20 } as const;

interface StatusBadgeProps {
  status: string | null | undefined;
  monitored?: boolean;
  size?: keyof typeof MARK_SIZE;
  /** After the word, quieter: "+56% against normal". */
  note?: ReactNode;
}

/** Status as shape and word (and colour). The word is always there. */
export function StatusBadge({ status, monitored = true, size = 'md', note }: StatusBadgeProps) {
  const meta = statusMeta(status, monitored);
  return (
    <span className={cx('status-badge', `status-${meta.key}`, size !== 'md' && `status-badge-${size}`)} title={meta.description}>
      <StatusIcon shape={meta.shape} color={meta.color} size={MARK_SIZE[size]} />
      <span className="status-label">{meta.label}</span>
      {note ? <span className="status-note">{note}</span> : null}
    </span>
  );
}

/** Legend for the three status levels, with the rule each one stands for. */
export function StatusLegend({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={cx('status-legend', compact && 'compact')} aria-label="Status levels">
      {STATUS_LEVELS.map((level) => {
        const meta = statusMeta(level);
        return (
          <li key={level}>
            <StatusIcon shape={meta.shape} color={meta.color} size={compact ? 10 : 14} />
            <span>
              {compact ? meta.label : <strong>{meta.label}</strong>}
              {compact ? null : <span className="legend-note"> {meta.description}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
