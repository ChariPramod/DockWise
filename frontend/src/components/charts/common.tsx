import { useState, type ReactNode } from 'react';
import { Symbols } from 'recharts';
import type { SeriesShape } from '../../lib/display';
import { formatDate, INK, toIsoDate } from '../../lib/display';
import { Icon } from '../Icon';

export const AXIS_TICK = { fill: INK.secondary, fontSize: 12 } as const;
export const CHART_MARGIN = { top: 12, right: 16, bottom: 4, left: 0 } as const;

export interface LegendItem {
  label: string;
  color: string;
  /**
   * line: a stroke; band: an interval; dot: a waiting ship or a single point; square: a
   * ship at berth; ring: an idle ship; anchorage: a charted outline; guide: a dashed
   * reference line.
   */
  kind?: 'line' | 'band' | 'dot' | 'square' | 'ring' | 'anchorage' | 'guide';
  /** Marker shape drawn on the line, for series told apart by shape as well as colour. */
  symbol?: SeriesShape;
  /** The last figure of the series: a <Num>, with `waiting` for ships waiting. */
  value?: ReactNode;
}

type KeyLook = Pick<LegendItem, 'color' | 'kind' | 'symbol'>;

function keyShape({ kind = 'line', color, symbol }: KeyLook): ReactNode {
  switch (kind) {
    case 'band':
      return <rect y="1" width="24" height="12" fill={color} />;
    case 'dot':
      return <circle cx="12" cy="7" r="4.5" fill={color} />;
    case 'square':
      // The ink outline keeps teal legible on map fills.
      return <rect x="8" y="3" width="8" height="8" fill={color} stroke={INK.primary} />;
    case 'ring':
      return <circle cx="12" cy="7" r="3.75" fill="none" stroke={color} strokeWidth="1.75" />;
    case 'anchorage':
      return <path d="M3 12.5L7 1.5H21L17 12.5z" fill="none" stroke={color} strokeWidth="1.25" strokeDasharray="4 2.5" />;
    case 'guide':
      return <path d="M0 7H24" stroke={color} strokeWidth="1.5" strokeDasharray="6 4" />;
    default:
      return (
        <>
          <path d="M0 7H24" stroke={color} strokeWidth="2" />
          {symbol ? (
            <Symbols cx={12} cy={7} type={symbol} size={10} sizeType="diameter" fill={color} stroke={INK.surface} strokeWidth={1} />
          ) : null}
        </>
      );
  }
}

/** The colour-and-shape key for one series, without its label. */
export function LegendKey({ item }: { item: KeyLook }) {
  return (
    <svg className="legend-key" width="24" height="14" viewBox="0 0 24 14" aria-hidden="true" focusable="false">
      {keyShape(item)}
    </svg>
  );
}

export function ChartLegend({ items, label = 'Legend' }: { items: LegendItem[]; label?: string }) {
  return (
    <ul className="chart-legend" aria-label={label}>
      {items.map((item) => (
        <li key={item.label}>
          <LegendKey item={item} />
          <span>{item.label}</span>
          {item.value === undefined ? null : <span className="legend-value">{item.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Tooltip frame: the date first, then one row per series, its value at the far end. */
export function TooltipBox({ t, children }: { t: number | string | undefined; children: ReactNode }) {
  const when = typeof t === 'number' ? formatDate(toIsoDate(t), { weekday: true }) : null;
  return (
    <div className="chart-tooltip">
      {when ? <p className="chart-tooltip-date">{when}</p> : null}
      <dl>{children}</dl>
    </div>
  );
}

interface TooltipRowProps extends KeyLook {
  label: string;
  value: string | null;
  /** The value counts waiting ships: italic, in the waiting colour. */
  waiting?: boolean;
}

export function TooltipRow({ label, value, waiting = false, ...look }: TooltipRowProps) {
  return (
    <div className="chart-tooltip-row">
      <dt>
        <LegendKey item={look} />
        {label}
      </dt>
      <dd className={waiting && value !== null ? 'figure-waiting' : undefined}>{value ?? 'not available'}</dd>
    </div>
  );
}

interface DataTableDisclosureProps {
  summary?: ReactNode;
  /** What the row says while the table is open. A summary of your own stays as it is. */
  openSummary?: ReactNode;
  children: ReactNode;
}

/** Under every chart: the same figures without the chart. */
export function DataTableDisclosure({ summary, openSummary, children }: DataTableDisclosureProps) {
  const [open, setOpen] = useState(false);
  const closed = summary ?? 'Show the figures as a table';
  return (
    <details className="table-disclosure" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <Icon name="chevron-down" size={14} />
        <span>{open ? (openSummary ?? summary ?? 'Hide the table') : closed}</span>
      </summary>
      {children}
    </details>
  );
}
