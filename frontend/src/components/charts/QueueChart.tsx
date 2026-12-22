import { useMemo } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { QueuePoint, QueueResponse } from '../../api/types';
import { breakGaps, DAILY_FROM, gapThresholdDays, includesSampledDays, niceMax, timeTicks, windowDays } from '../../lib/chart';
import { formatCount, formatInteger, formatTick, INK, parseIsoDate, SERIES } from '../../lib/display';
import { DateText, Num } from '../Num';
import { AXIS_TICK, CHART_MARGIN, ChartLegend, DataTableDisclosure, TooltipBox, TooltipRow } from './common';

interface Row {
  t: number;
  waiting: number | null;
  at_berth: number | null;
  /** A blank inserted inside a long gap so the lines break there. */
  gap?: true;
}

function QueueTooltip({ active, payload, label }: TooltipContentProps) {
  const row = payload?.[0]?.payload as Row | undefined;
  if (!active || !row || row.gap) return null;
  return (
    <TooltipBox t={label as number}>
      <TooltipRow color={SERIES.waiting} label="Ships waiting" value={formatCount(row.waiting)} waiting />
      <TooltipRow color={SERIES.atBerth} label="At berth" value={formatCount(row.at_berth)} />
    </TooltipBox>
  );
}

export function QueueTable({ series }: { series: QueuePoint[] }) {
  return (
    <div className="table-scroll" role="region" aria-label="Queue history table" tabIndex={0}>
      <table className="data-table compact">
        <caption>Daily averages on each day with data. Peak is the most ships waiting in any hour.</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col" className="num-cell">Ships waiting</th>
            <th scope="col" className="num-cell">Peak waiting</th>
            <th scope="col" className="num-cell">Cargo waiting</th>
            <th scope="col" className="num-cell">Tankers waiting</th>
            <th scope="col" className="num-cell">At berth</th>
            <th scope="col" className="num-cell">Berth arrivals</th>
            <th scope="col" className="num-cell">Mean wait (h)</th>
          </tr>
        </thead>
        <tbody>
          {[...series].reverse().map((p) => (
            <tr key={p.date}>
              <th scope="row">
                <DateText iso={p.date} />
              </th>
              <td className="num-cell">
                <Num waiting value={p.waiting} />
              </td>
              <td className="num-cell">
                <Num value={p.waiting_max} />
              </td>
              <td className="num-cell">
                <Num value={p.waiting_cargo} />
              </td>
              <td className="num-cell">
                <Num value={p.waiting_tanker} />
              </td>
              <td className="num-cell">
                <Num value={p.at_berth} />
              </td>
              <td className="num-cell">
                <Num value={p.berth_arrivals} format={formatInteger} missing="not measured for this day" />
              </td>
              <td className="num-cell">
                <Num value={p.wait_hours_mean} format={formatInteger} missing="not measured for this day" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Ships waiting and at berth over a window, one point per day with data. */
export function QueueChart({ data }: { data: QueueResponse }) {
  const startMs = parseIsoDate(data.start) ?? 0;
  const endMs = parseIsoDate(data.end) ?? 0;

  const { rows, threshold, values } = useMemo(() => {
    const points: Row[] = data.series
      .map((p) => ({ t: parseIsoDate(p.date), waiting: p.waiting, at_berth: p.at_berth }))
      .filter((r): r is Row => r.t !== null)
      .sort((a, b) => a.t - b.t);
    const gap = gapThresholdDays(points.map((r) => r.t));
    return {
      rows: breakGaps(points, gap, (t): Row => ({ t, waiting: null, at_berth: null, gap: true })),
      threshold: Math.round(gap),
      values: points.flatMap((r) => [r.waiting, r.at_berth]),
    };
  }, [data.series]);

  const { ticks, step } = timeTicks(startMs, endMs, 6);
  const yMax = niceMax(values, 4);
  const days = data.stats.days ?? data.series.length;
  const totalDays = windowDays(startMs, endMs);

  return (
    <figure className="chart">
      <ChartLegend
        label="Series"
        items={[
          { label: 'Ships waiting (daily average)', color: SERIES.waiting },
          { label: 'Ships at berth (daily average)', color: SERIES.atBerth },
        ]}
      />
      <div className="chart-frame" style={{ height: 280 }}>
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
            <Tooltip content={QueueTooltip} cursor={{ stroke: INK.pointer }} isAnimationActive={false} />
            <Line
              type="linear"
              dataKey="waiting"
              name="Ships waiting"
              stroke={SERIES.waiting}
              strokeWidth={2}
              dot={{ r: 4, fill: SERIES.waiting, stroke: INK.surface, strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: INK.surface, strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              type="linear"
              dataKey="at_berth"
              name="At berth"
              stroke={SERIES.atBerth}
              strokeWidth={2}
              dot={{ r: 4, fill: SERIES.atBerth, stroke: INK.surface, strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: INK.surface, strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption>
        <DateText iso={data.start} /> to <DateText iso={data.end} />: {days} of {totalDays} days have data, marked by dots.
        {includesSampledDays(startMs) ? (
          <>
            {' '}
            The archive is processed for every day from <DateText iso={DAILY_FROM} />, and for sampled days only before that.
          </>
        ) : null}{' '}
        Lines join neighbouring days up to {threshold} days apart and longer gaps are left blank.
      </figcaption>
      <DataTableDisclosure>
        <QueueTable series={data.series} />
      </DataTableDisclosure>
    </figure>
  );
}
