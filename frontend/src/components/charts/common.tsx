import type { ReactNode } from 'react';
import { Symbols } from 'recharts';
import type { SeriesShape } from '../../lib/display';
import { formatDate, INK, toIsoDate } from '../../lib/display';

export const AXIS_TICK = { fill: INK.secondary, fontSize: 12 } as const;
export const CHART_MARGIN = { top: 12, right: 16, bottom: 4, left: 0 } as const;

export interface LegendItem {
  label: string;
  color: string;
  /** line: a stroke key; band: a filled swatch; dot: a filled circle. */
  kind?: 'line' | 'band' | 'dot';
  /** Marker shape drawn on the line, for series told apart by shape as well as colour. */
  symbol?: SeriesShape;
}

/** The colour-and-shape key for one series, without its label. */
export function LegendKey({ item }: { item: LegendItem }) {
  if (item.symbol) {
    return (
      <svg width="24" height="12" viewBox="0 0 24 12" aria-hidden="true" focusable="false">
        <line x1="0" y1="6" x2="24" y2="6" stroke={item.color} strokeWidth="2" />
        <Symbols cx={12} cy={6} type={item.symbol} size={10} sizeType="diameter" fill={item.color} stroke="#ffffff" strokeWidth={1} />
      </svg>
    );
  }
  const kind = item.kind ?? 'line';
  return <span className={`legend-${kind}`} style={{ background: item.color }} aria-hidden="true" />;
}

export function ChartLegend({ items, label = 'Legend' }: { items: LegendItem[]; label?: string }) {
  return (
    <ul className="chart-legend" aria-label={label}>
      {items.map((item) => (
        <li key={item.label}>
          <LegendKey item={item} />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** Tooltip frame: the date first, then one row per series with the value leading. */
export function TooltipBox({ t, children }: { t: number | string | undefined; children: ReactNode }) {
  const when = typeof t === 'number' ? formatDate(toIsoDate(t), { weekday: true }) : null;
  return (
    <div className="chart-tooltip">
      {when ? <p className="chart-tooltip-date">{when}</p> : null}
      <dl>{children}</dl>
    </div>
  );
}

export function TooltipRow({ color, label, value }: { color: string; label: string; value: string | null }) {
  return (
    // Value shown first (CSS order), label second; the DOM keeps dt before dd.
    <div className="chart-tooltip-row">
      <dt>
        <span className="legend-line" style={{ background: color }} aria-hidden="true" />
        {label}
      </dt>
      <dd>{value ?? 'not available'}</dd>
    </div>
  );
}

/** "Data table" disclosure under a chart: the same figures without the chart. */
export function DataTableDisclosure({ summary = 'Show the figures as a table', children }: { summary?: string; children: ReactNode }) {
  return (
    <details className="table-disclosure">
      <summary>{summary}</summary>
      {children}
    </details>
  );
}
