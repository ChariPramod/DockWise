import { useMemo } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import type { ForecastAvailable, ForecastHorizon } from '../../api/types';
import { niceMax, timeTicks } from '../../lib/chart';
import { formatCount, formatTick, INK, intervalName, isMissing, parseIsoDate, SERIES } from '../../lib/display';
import { AXIS_TICK, CHART_MARGIN, ChartLegend, TooltipBox, TooltipRow } from './common';

interface Row {
  t: number;
  band: [number, number] | null;
  p10: number | null;
  p50: number | null;
  p90: number | null;
  horizon: number | null;
  observed: number | null;
}

function ForecastTooltip({ active, payload, label, intervalLabel }: TooltipContentProps & { intervalLabel: string }) {
  const row = payload?.[0]?.payload as Row | undefined;
  if (!active || !row) return null;
  if (row.horizon === null) {
    return (
      <TooltipBox t={label as number}>
        <TooltipRow kind="dot" color={INK.observed} label="Observed on the data date" value={formatCount(row.observed)} waiting />
      </TooltipBox>
    );
  }
  const interval = row.p10 === null || row.p90 === null ? null : `${formatCount(row.p10)}–${formatCount(row.p90)}`;
  return (
    <TooltipBox t={label as number}>
      <TooltipRow
        color={SERIES.forecast}
        label={`Median, ${row.horizon} day${row.horizon === 1 ? '' : 's'} ahead`}
        value={formatCount(row.p50)}
        waiting
      />
      <TooltipRow kind="band" color={SERIES.interval} label={intervalLabel} value={interval} waiting />
    </TooltipBox>
  );
}

interface ForecastChartProps {
  forecast: ForecastAvailable;
  /** Ships waiting on the data date (the last observed value), if known. */
  observed: number | null;
}

/** Fan chart: the p10–p90 band, the median line and the last observed value. */
export function ForecastChart({ forecast, observed }: ForecastChartProps) {
  const originMs = parseIsoDate(forecast.origin) ?? 0;
  const rows = useMemo<Row[]>(() => {
    const horizons = forecast.horizons
      .map((h) => ({ h, t: parseIsoDate(h.date) }))
      .filter((x): x is { h: ForecastHorizon; t: number } => x.t !== null)
      .sort((a, b) => a.t - b.t)
      .map(({ h, t }) => ({
        t,
        band: isMissing(h.p10) || isMissing(h.p90) ? null : ([h.p10, h.p90] as [number, number]),
        p10: h.p10,
        p50: h.p50,
        p90: h.p90,
        horizon: h.horizon_days,
        observed: null,
      }));
    return [{ t: originMs, band: null, p10: null, p50: null, p90: null, horizon: null, observed }, ...horizons];
  }, [forecast.horizons, originMs, observed]);

  const endMs = rows[rows.length - 1]?.t ?? originMs;
  const { ticks, step } = timeTicks(originMs, endMs, 7);
  const yMax = niceMax([...rows.map((r) => r.p90), ...rows.map((r) => r.p50), observed], 4);
  const intervalLabel = intervalName(forecast.interval);

  return (
    <figure className="chart">
      <ChartLegend
        label="Series"
        items={[
          { label: 'Median forecast (p50)', color: SERIES.forecast },
          { label: `${intervalLabel} (${forecast.interval.lower} to ${forecast.interval.upper})`, color: SERIES.interval, kind: 'band' },
          { label: 'Observed on the data date', color: INK.observed, kind: 'dot' },
        ]}
      />
      <div className="chart-frame" style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={CHART_MARGIN}>
            <CartesianGrid vertical={false} stroke={INK.grid} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={[originMs, endMs]}
              ticks={ticks}
              tickFormatter={(v: number) => formatTick(v, step)}
              tick={AXIS_TICK}
              stroke={INK.axis}
              tickLine={false}
              minTickGap={12}
            />
            <YAxis domain={[0, yMax]} allowDecimals={false} width={36} tick={AXIS_TICK} stroke={INK.axis} tickLine={false} axisLine={false} />
            <Tooltip
              content={(props) => <ForecastTooltip {...props} intervalLabel={intervalLabel} />}
              cursor={{ stroke: INK.pointer }}
              isAnimationActive={false}
            />
            <Area
              type="linear"
              dataKey="band"
              name={intervalLabel}
              stroke="none"
              fill={SERIES.interval}
              fillOpacity={1}
              connectNulls={false}
              isAnimationActive={false}
              activeDot={false}
            />
            <Line
              type="linear"
              dataKey="p50"
              name="Median"
              stroke={SERIES.forecast}
              strokeWidth={2}
              dot={{ r: 3, fill: SERIES.forecast, stroke: INK.surface, strokeWidth: 1.5 }}
              activeDot={{ r: 5 }}
              connectNulls={false}
              isAnimationActive={false}
            />
            <ReferenceLine x={originMs} stroke={INK.axis} label={{ value: 'Data date', position: 'insideTopLeft', fill: INK.secondary, fontSize: 12 }} />
            {observed !== null ? (
              <ReferenceDot x={originMs} y={observed} r={5} fill={INK.observed} stroke={INK.surface} strokeWidth={2} ifOverflow="extendDomain" />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
