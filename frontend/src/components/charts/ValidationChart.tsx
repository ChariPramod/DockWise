import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import type { ValidationPoint } from '../../api/types';
import { breakGaps, gapThresholdDays, niceMax, timeTicks } from '../../lib/chart';
import { CATEGORICAL_SHAPES, DAY_MS, formatCount, formatTick, INK, parseIsoDate, SERIES } from '../../lib/display';
import { DateText, Num } from '../Num';
import { AXIS_TICK, CHART_MARGIN, ChartLegend, DataTableDisclosure, TooltipBox, TooltipRow } from './common';

const LINES = [
  { key: 'bts', name: 'BTS', color: SERIES.bts, legend: 'BTS: containerships awaiting berth' },
  { key: 'aisLarge', name: 'AIS large cargo', color: SERIES.aisLarge, legend: 'AIS: large cargo ships waiting (200 m and over)' },
  { key: 'aisAll', name: 'AIS all cargo', color: SERIES.aisAll, legend: 'AIS: all cargo ships waiting' },
  { key: 'aisContainer', name: 'AIS container ships', color: SERIES.aisContainer, legend: 'AIS: container ships waiting (tagged by berth)' },
] as const;

interface Row {
  t: number;
  bts: number | null;
  aisLarge: number | null;
  aisAll: number | null;
  aisContainer: number | null;
  segment: string | null;
  gap?: true;
}

/** "Los Angeles-Long Beach, queue held offshore" → "queue held offshore"; the port alone → null. */
export function segmentNote(segment: string, port: string): string | null {
  if (segment === port) return null;
  return segment.startsWith(`${port}, `) ? segment.slice(port.length + 2) : segment;
}

function ValidationTooltip({ active, payload, label, port, container }: TooltipContentProps & { port: string; container: boolean }) {
  const row = payload?.[0]?.payload as Row | undefined;
  if (!active || !row || row.gap) return null;
  const note = row.segment ? segmentNote(row.segment, port) : null;
  return (
    <TooltipBox t={label as number}>
      <TooltipRow color={SERIES.bts} label="BTS: containerships awaiting berth" value={formatCount(row.bts)} />
      <TooltipRow color={SERIES.aisLarge} label="AIS: large cargo ships waiting" value={formatCount(row.aisLarge)} />
      <TooltipRow color={SERIES.aisAll} label="AIS: all cargo ships waiting" value={formatCount(row.aisAll)} />
      {container ? (
        <TooltipRow color={SERIES.aisContainer} label="AIS: container ships waiting" value={formatCount(row.aisContainer)} />
      ) : null}
      {note ? (
        <div className="chart-tooltip-row">
          <dt>Period</dt>
          <dd>{note}</dd>
        </div>
      ) : null}
    </TooltipBox>
  );
}

/** Contiguous runs of one segment, for shading. */
function segmentRuns(rows: Row[], port: string): { from: number; to: number; note: string }[] {
  const runs: { from: number; to: number; note: string }[] = [];
  for (const row of rows) {
    if (row.gap || !row.segment) continue;
    const note = segmentNote(row.segment, port);
    if (!note) continue;
    const last = runs[runs.length - 1];
    if (last && last.note === note) last.to = row.t;
    else runs.push({ from: row.t, to: row.t, note });
  }
  return runs;
}

/** AIS-derived counts against the official BTS series for one port. */
export function ValidationChart({ port, points }: { port: string; points: ValidationPoint[] }) {
  const { rows, runs, startMs, endMs, values, container } = useMemo(() => {
    const sorted: Row[] = points
      .flatMap((p): Row[] => {
        const t = parseIsoDate(p.date);
        return t === null
          ? []
          : [
              {
                t,
                bts: p.bts_awaiting_berth,
                aisLarge: p.waiting_large_cargo_mean,
                aisAll: p.waiting_cargo_mean,
                aisContainer: p.waiting_container_mean ?? null,
                segment: p.segment,
              },
            ];
      })
      .sort((a, b) => a.t - b.t);
    const gap = gapThresholdDays(sorted.map((r) => r.t));
    const withGaps = breakGaps(sorted, gap, (t): Row => ({ t, bts: null, aisLarge: null, aisAll: null, aisContainer: null, segment: null, gap: true }));
    return {
      rows: withGaps,
      runs: segmentRuns(sorted, port),
      startMs: sorted[0]?.t ?? 0,
      endMs: sorted[sorted.length - 1]?.t ?? 0,
      values: sorted.flatMap((r) => [r.bts, r.aisLarge, r.aisAll, r.aisContainer]),
      // older snapshots have no container count: draw that line only when there is one
      container: sorted.some((r) => r.aisContainer !== null),
    };
  }, [points, port]);
  const lines = LINES.map((line, i) => ({ ...line, shape: CATEGORICAL_SHAPES[i] })).filter(
    (line) => line.key !== 'aisContainer' || container,
  );

  const { ticks, step } = timeTicks(startMs, endMs, 6);
  const yMax = niceMax(values, 4);
  const half = 3.5 * DAY_MS;

  return (
    <figure className="chart">
      <h3 className="chart-title">{port}</h3>
      <ChartLegend
        label={`Series for ${port}`}
        items={lines.map((line) => ({ label: line.legend, color: line.color, symbol: line.shape }))}
      />
      <div className="chart-frame" style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={CHART_MARGIN}>
            <CartesianGrid vertical={false} stroke={INK.grid} />
            {runs.map((run) => (
              <ReferenceArea
                key={`${run.note}-${run.from}`}
                x1={run.from - half}
                x2={run.to + half}
                fill={INK.secondary}
                fillOpacity={0.1}
                ifOverflow="hidden"
                label={{ value: run.note, position: 'insideTop', fill: INK.secondary, fontSize: 11 }}
              />
            ))}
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
            <Tooltip content={(props) => <ValidationTooltip {...props} port={port} container={container} />} cursor={{ stroke: INK.pointer }} isAnimationActive={false} />
            {lines.map((line) => (
              <Line
                key={line.key}
                type="linear"
                dataKey={line.key}
                name={line.name}
                stroke={line.color}
                strokeWidth={2}
                dot={{ symbol: line.shape, r: 4, fill: line.color, stroke: INK.surface, strokeWidth: 1 }}
                activeDot={{ symbol: line.shape, r: 6, fill: line.color, stroke: INK.surface, strokeWidth: 1 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption>
        {points.length} days with both series, <DateText iso={points[0]?.date} /> to <DateText iso={points[points.length - 1]?.date} />.
        Shaded spans mark periods the validation treats separately.
      </figcaption>
      <DataTableDisclosure>
        <div className="table-scroll" role="region" aria-label={`Validation table, ${port}`} tabIndex={0}>
          <table className="data-table compact">
            <caption>{port}: ships counted on each day with both series.</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col" className="num-cell">BTS awaiting berth</th>
                <th scope="col" className="num-cell">AIS large cargo waiting</th>
                <th scope="col" className="num-cell">AIS all cargo waiting</th>
                {container ? <th scope="col" className="num-cell">AIS container ships waiting</th> : null}
                <th scope="col">Period</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={`${p.date}-${p.segment}`}>
                  <th scope="row">
                    <DateText iso={p.date} />
                  </th>
                  <td className="num-cell">
                    <Num value={p.bts_awaiting_berth} />
                  </td>
                  <td className="num-cell">
                    <Num value={p.waiting_large_cargo_mean} />
                  </td>
                  <td className="num-cell">
                    <Num value={p.waiting_cargo_mean} />
                  </td>
                  {container ? (
                    <td className="num-cell">
                      <Num value={p.waiting_container_mean ?? null} />
                    </td>
                  ) : null}
                  <td>{segmentNote(p.segment, port) ?? 'main'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataTableDisclosure>
    </figure>
  );
}
