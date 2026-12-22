import { useMemo } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import { breakGaps, gapThresholdDays, niceMax, timeTicks } from '../../lib/chart';
import { CATEGORICAL, CATEGORICAL_SHAPES, formatCount, formatTick, INK, parseIsoDate, toIsoDate } from '../../lib/display';
import { DateText, Num } from '../Num';
import { AXIS_TICK, CHART_MARGIN, ChartLegend, DataTableDisclosure, TooltipBox, TooltipRow } from './common';

export interface CompareSeries {
  key: string;
  label: string;
  /** Colour and shape slot, fixed per port while it stays selected. */
  slot: number;
  points: { date: string; value: number | null }[];
}

type Row = { t: number; gap?: true } & Record<string, number | null | true | undefined>;

const color = (slot: number) => CATEGORICAL[slot % CATEGORICAL.length] ?? CATEGORICAL[0];
const shape = (slot: number) => CATEGORICAL_SHAPES[slot % CATEGORICAL_SHAPES.length] ?? CATEGORICAL_SHAPES[0];
const valueOf = (row: Row, key: string) => {
  const v = row[key];
  return typeof v === 'number' ? v : null;
};

function CompareTooltip({ active, payload, label, series }: TooltipContentProps & { series: CompareSeries[] }) {
  const row = payload?.[0]?.payload as Row | undefined;
  if (!active || !row || row.gap) return null;
  return (
    <TooltipBox t={label as number}>
      {series.map((s) => (
        <TooltipRow key={s.key} color={color(s.slot)} symbol={shape(s.slot)} label={s.label} value={formatCount(valueOf(row, s.key))} />
      ))}
    </TooltipBox>
  );
}

interface CompareChartProps {
  series: CompareSeries[];
  start: string;
  end: string;
  measure: string;
}

/** Overlaid history for 2–4 ports: one colour and one marker shape per port. */
export function CompareChart({ series, start, end, measure }: CompareChartProps) {
  const startMs = parseIsoDate(start) ?? 0;
  const endMs = parseIsoDate(end) ?? 0;

  const { rows, values } = useMemo(() => {
    const byTime = new Map<number, Row>();
    for (const s of series) {
      for (const p of s.points) {
        const t = parseIsoDate(p.date);
        if (t === null) continue;
        const row = byTime.get(t) ?? { t };
        row[s.key] = p.value;
        byTime.set(t, row);
      }
    }
    const sorted = [...byTime.values()].sort((a, b) => a.t - b.t);
    const gap = gapThresholdDays(sorted.map((r) => r.t));
    return {
      rows: breakGaps(sorted, gap, (t): Row => ({ t, gap: true })),
      values: series.flatMap((s) => s.points.map((p) => p.value)),
    };
  }, [series]);

  const { ticks, step } = timeTicks(startMs, endMs, 6);
  const yMax = niceMax(values, 4);

  return (
    <figure className="chart">
      <ChartLegend label="Ports" items={series.map((s) => ({ label: s.label, color: color(s.slot), symbol: shape(s.slot) }))} />
      <div className="chart-frame" style={{ height: 300 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={CHART_MARGIN}>
            <CartesianGrid vertical={false} stroke={INK.grid} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={[startMs, endMs]}
              ticks={ticks}
              tickFormatter={(v: number) => formatTick(v, step)}
              tick={AXIS_TICK}
              stroke={INK.axis}
              tickLine={false}
              minTickGap={12}
            />
            <YAxis domain={[0, yMax]} allowDecimals={false} width={36} tick={AXIS_TICK} stroke={INK.axis} tickLine={false} axisLine={false} />
            <Tooltip content={(props) => <CompareTooltip {...props} series={series} />} cursor={{ stroke: INK.pointer }} isAnimationActive={false} />
            {series.map((s) => (
              <Line
                key={s.key}
                type="linear"
                dataKey={s.key}
                name={s.label}
                stroke={color(s.slot)}
                strokeWidth={2}
                dot={{ symbol: shape(s.slot), r: 5, fill: color(s.slot), stroke: INK.surface, strokeWidth: 1 }}
                activeDot={{ symbol: shape(s.slot), r: 7, fill: color(s.slot), stroke: INK.surface, strokeWidth: 1 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption>
        {measure}, daily average, <DateText iso={start} /> to <DateText iso={end} />. Each port has its own colour and marker
        shape. Gaps between days with data longer than a few weeks are left blank.
      </figcaption>
      <DataTableDisclosure>
        <div className="table-scroll" role="region" aria-label="Comparison history table" tabIndex={0}>
          <table className="data-table compact">
            <caption>{measure} on each day with data (daily average).</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                {series.map((s) => (
                  <th key={s.key} scope="col" className="num-cell">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((r) => !r.gap)
                .reverse()
                .map((r) => (
                  <tr key={r.t}>
                    <th scope="row">
                      <DateText iso={toIsoDate(r.t)} />
                    </th>
                    {series.map((s) => (
                      <td key={s.key} className="num-cell">
                        <Num value={valueOf(r, s.key)} />
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </DataTableDisclosure>
    </figure>
  );
}
