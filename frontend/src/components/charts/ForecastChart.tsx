import { useMemo, type ReactNode } from 'react';
import type { ForecastAvailable, ForecastHorizon } from '../../api/types';
import { byDay, countScale, spreadLabels, within, type AxisTick } from '../../lib/chart';
import { DAY_MS, formatCount, formatDate, formatTick, INK, intervalName, isMissing, parseIsoDate, SERIES } from '../../lib/display';
import { DateText, Num } from '../Num';
import { ChartFrame, ChartTable, type ChartFrameProps } from './ChartFrame';
import { ChartLegend, TooltipBox, TooltipRow } from './common';
import { EndLabel, Plot, PlotLine, PlotPoint, usePick, usePlotBox, usePlotScale, type PlotBox, type PlotScale } from './Plot';

const FORECAST_STEPS = [1, 2, 5, 10, 25, 50, 100, 200, 500] as const;
const nextDay = within(1);

type Horizon = ForecastHorizon & { t: number };

/** "p90" becomes "90th", "p2.5" becomes "2.5th"; any other name stays as it was sent. */
export function quantileName(field: string): string {
  const m = /^p(\d+(?:\.\d+)?)$/.exec(field);
  if (!m) return field;
  const n = Number(m[1]);
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = !Number.isInteger(n) || teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

/**
 * Where a day's interval comes from: "baseline:ar1 with gbm_v1 interval" takes it from the
 * named model, a method without that part from itself.
 */
export function intervalSource(method: string | undefined): string | null {
  if (!method) return null;
  return / with (.+) interval$/.exec(method)?.[1] ?? method;
}

function sourceInWords(source: string): string {
  if (source === 'baseline:ar1') return 'the AR(1) baseline';
  return source.startsWith('baseline:') ? `the ${source.slice(9)} baseline` : 'the model';
}

interface IntervalRun {
  source: string | null;
  days: Horizon[];
}

/** Days next to each other whose intervals come from the same method. */
function intervalRuns(horizons: readonly Horizon[]): IntervalRun[] {
  const runs: IntervalRun[] = [];
  let before: Horizon | null = null;
  for (const h of horizons) {
    if (isMissing(h.p10) || isMissing(h.p90)) {
      before = null;
      continue;
    }
    const source = intervalSource(h.model);
    const run = runs[runs.length - 1];
    if (run && before && run.source === source && nextDay(before.t, h.t)) run.days.push(h);
    else runs.push({ source, days: [h] });
    before = h;
  }
  return runs;
}

const dayRange = (days: readonly Horizon[]) => {
  const first = days[0]?.horizon_days;
  const last = days[days.length - 1]?.horizon_days;
  if (first === last) return `day ${first}`;
  return `days ${first} ${(last ?? 0) - (first ?? 0) === 1 ? 'and' : 'to'} ${last}`;
};

function Interval({ days, scale }: { days: readonly Horizon[]; scale: PlotScale }) {
  // A run of one day gets some width, or it could not be seen.
  const at = days.length > 1 ? days.map((h) => ({ x: scale.x(h.t), h })) : days.flatMap((h) => [-5, 5].map((d) => ({ x: scale.x(h.t) + d, h })));
  const upper = at.map(({ x, h }) => `${x} ${scale.y(h.p90 ?? 0)}`);
  const lower = at.map(({ x, h }) => `${x} ${scale.y(h.p10 ?? 0)}`).reverse();
  return <path d={`M${[...upper, ...lower].join('L')}Z`} fill={SERIES.interval} />;
}

/** The dashed line between two methods, with its words on the side that has room for them. */
function MethodChange({ x, day, box, quiet }: { x: number; day: number; box: PlotBox; quiet: boolean }) {
  const words = box.compact ? `Other method from day ${day}` : `The interval changes method on day ${day}`;
  const left = x - box.left > words.length * 6 + 14;
  return (
    <>
      <path d={`M${x} ${box.top}V${box.bottom}`} stroke={INK.axis} strokeDasharray="2 3" />
      {quiet ? null : (
        <text x={left ? x - 7 : x + 7} y={box.top + 16} textAnchor={left ? 'end' : 'start'} className="plot-text">
          {words}
        </text>
      )}
    </>
  );
}

function ForecastTable({ forecast, days }: { forecast: ForecastAvailable; days: readonly Horizon[] }) {
  const { interval } = forecast;
  return (
    <ChartTable
      wide
      label={`Forecast for ${forecast.port}, day by day`}
      note={`Ships waiting, daily average. The ${intervalName(interval)} runs from the ${quantileName(interval.lower)} to the ${quantileName(interval.upper)} percentile.`}
    >
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col" className="num-cell">Day</th>
          <th scope="col" className="num-cell">{quantileName(interval.lower)}</th>
          <th scope="col" className="num-cell">Median</th>
          <th scope="col" className="num-cell">{quantileName(interval.upper)}</th>
        </tr>
      </thead>
      <tbody>
        {days.map((h) => (
          <tr key={h.horizon_days}>
            <th scope="row">
              <DateText iso={h.date} />
            </th>
            <td className="num-cell">{h.horizon_days}</td>
            <td className="num-cell">
              <Num waiting value={h.p10} />
            </td>
            <td className="num-cell">
              <Num waiting value={h.p50} />
            </td>
            <td className="num-cell">
              <Num waiting value={h.p90} />
            </td>
          </tr>
        ))}
      </tbody>
    </ChartTable>
  );
}

interface ForecastChartProps extends Pick<ChartFrameProps, 'level' | 'control' | 'busy'> {
  forecast: ForecastAvailable;
  /** Ships waiting on the data date (the last observed value), if known. */
  observed: number | null;
  title?: string;
}

/** The forecast for the days after the data date: the interval, the median and the last count. */
export function ForecastChart({ forecast, observed, title, level, control, busy }: ForecastChartProps) {
  const origin = parseIsoDate(forecast.origin) ?? 0;
  const { interval } = forecast;
  const intervalLabel = intervalName(interval);

  const { horizons, days, median, counts, runs } = useMemo(() => {
    const after = byDay(forecast.horizons).filter((h) => h.t > origin);
    return {
      horizons: after,
      // The data date is a day of the chart too: it has the last count.
      days: [origin, ...after.map((h) => h.t)],
      median: [null, ...after.map((h) => h.p50)],
      counts: countScale([observed, ...after.flatMap((h) => [h.p50, h.p90])], 4, FORECAST_STEPS),
      runs: intervalRuns(after),
    };
  }, [forecast.horizons, origin, observed]);

  const end = days[days.length - 1] as number;
  const [boxRef, box] = usePlotBox({ height: [330, 250], right: [104, 8], bottom: 44 });
  const scale = usePlotScale(box, origin, end, counts.top, 10);
  const pick = usePick(days);
  const last = horizons[horizons.length - 1];
  const picked = pick.index === null ? null : (horizons[pick.index - 1] ?? null);
  const onOrigin = pick.index === 0;

  const ticks = days.map((t, i): AxisTick => {
    const day = Math.round((t - origin) / DAY_MS);
    if (i !== 0 && t !== end && day % 7 !== 0) return { t };
    return { t, label: formatTick(t, 'day'), note: i === 0 ? 'data date' : `day ${day}`, align: i === 0 ? 'start' : t === end ? 'end' : 'middle' };
  });

  const changes = runs.slice(1).flatMap((run, i) => {
    const before = (runs[i] as IntervalRun).days;
    const from = before[before.length - 1] as Horizon;
    const to = run.days[0] as Horizon;
    return run.source !== (runs[i] as IntervalRun).source && nextDay(from.t, to.t) ? [{ run, x: (scale.x(from.t) + scale.x(to.t)) / 2 }] : [];
  });

  const ends = last
    ? [
        { key: 'upper', name: quantileName(interval.upper), value: last.p90, className: 'plot-end-waiting plot-end-light' },
        { key: 'median', name: 'Median', value: last.p50, className: 'plot-end-waiting' },
        { key: 'lower', name: quantileName(interval.lower), value: last.p10, className: 'plot-end-waiting plot-end-light' },
      ].filter((label): label is typeof label & { value: number } => !isMissing(label.value))
    : [];
  const endYs = spreadLabels(
    ends.map((label) => scale.y(label.value)),
    box.bottom,
  );

  const range = (h: Horizon | null) => (h && !isMissing(h.p10) && !isMissing(h.p90) ? `${formatCount(h.p10)}–${formatCount(h.p90)}` : null);
  const legendValue = (value: ReactNode) => (box.compact && pick.index !== null ? value : undefined);
  const inTen = interval.coverage_pct / 10;
  const observedY = Math.max(scale.y(observed ?? 0) - 22, 26);

  return (
    <ChartFrame
      title={title ?? `${forecast.port}, ${horizons.length}-day forecast`}
      level={level}
      date={forecast.origin}
      dateLabel="Forecast from"
      control={control}
      busy={busy}
      legend={
        <ChartLegend
          label="What is drawn"
          items={[
            { label: 'Median forecast', color: SERIES.forecast, kind: 'points', value: legendValue(<Num waiting value={picked?.p50} missing="the forecast starts the day after" />) },
            { label: intervalLabel, color: SERIES.interval, kind: 'band', value: legendValue(<span className="figure-waiting">{range(picked) ?? <Num value={null} missing="the forecast starts the day after" />}</span>) },
            { label: 'Observed', color: INK.observed, kind: 'dot', value: onOrigin ? legendValue(<Num waiting value={observed} />) : undefined },
          ]}
        />
      }
      note={
        <>
          The {intervalLabel} is the range that should hold the daily average{' '}
          {Number.isInteger(inTen) ? `${inTen} times in 10` : `in ${interval.coverage_pct}% of cases`}.
          {changes.map(({ run }, i) => (
            <span key={i}>
              {' '}
              On {dayRange(run.days)} it comes from {sourceInWords(run.source ?? '')} instead of {sourceInWords(runs[runs.indexOf(run) - 1]?.source ?? '')}, so its
              width changes there.
            </span>
          ))}
        </>
      }
      table={<ForecastTable forecast={forecast} days={horizons} />}
    >
      <Plot
        boxRef={boxRef}
        box={box}
        scale={scale}
        name={`Forecast of ships waiting at ${forecast.port}, ${horizons.length} days from ${formatDate(forecast.origin) ?? 'the data date'}`}
        unit="Ships waiting"
        counts={counts}
        ticks={ticks}
        days={days}
        pick={pick}
        words={(i) => {
          const h = horizons[i - 1];
          if (!h) return `Data date, observed: ${formatCount(observed) ?? 'not available'} ships waiting.`;
          const low = formatCount(h.p10);
          const high = formatCount(h.p90);
          return `Day ${h.horizon_days}: median ${formatCount(h.p50) ?? 'not available'}, ${intervalLabel} ${low && high ? `${low} to ${high}` : 'not available'}.`;
        }}
        readout={
          pick.index === null ? null : (
            <TooltipBox t={days[pick.index]}>
              {picked ? (
                <>
                  <TooltipRow kind="points" color={SERIES.forecast} label={`Median, day ${picked.horizon_days}`} value={formatCount(picked.p50)} waiting />
                  <TooltipRow kind="band" color={SERIES.interval} label={intervalLabel} value={range(picked)} waiting />
                </>
              ) : (
                <TooltipRow kind="dot" color={INK.observed} label="Observed" value={formatCount(observed)} waiting />
              )}
            </TooltipBox>
          )
        }
        front={
          <>
            {picked ? <PlotPoint scale={scale} day={picked.t} value={picked.p50} color={SERIES.forecast} r={5} /> : null}
            <PlotPoint scale={scale} day={origin} value={observed} color={INK.observed} r={5.5} />
            {/* On a phone the readout is the legend, so these words may stay unless the date stands there. */}
            {observed !== null && pick.index === null ? (
              <text x={scale.x(origin) - 5} y={observedY} className="plot-end plot-end-lean">
                <tspan fontStyle="normal">Observed</tspan>
                <tspan dx="5" className="plot-end-value">
                  {formatCount(observed)}
                </tspan>
              </text>
            ) : null}
            {!box.compact ? (
              ends.map((label, i) => (
                <EndLabel key={label.key} x={box.right + 10} y={endYs[i] as number} name={label.name} value={formatCount(label.value)} className={label.className} />
              ))
            ) : last && !isMissing(last.p50) && pick.index === null ? (
              <text x={box.right} y={scale.y(last.p50) - 12} textAnchor="end" className="plot-end plot-end-lean">
                <tspan className="plot-end-value">{formatCount(last.p50)}</tspan>
              </text>
            ) : null}
          </>
        }
      >
        {runs.map((run) => (
          <Interval key={run.days[0]?.t} days={run.days} scale={scale} />
        ))}
        {changes.map(({ run, x }) => (
          <MethodChange key={x} x={x} day={run.days[0]?.horizon_days ?? 0} box={box} quiet={pick.index !== null} />
        ))}
        <PlotLine scale={scale} days={days} values={median} color={SERIES.forecast} joins={nextDay} />
        {horizons.map((h) => (
          <PlotPoint key={h.t} scale={scale} day={h.t} value={h.p50} color={SERIES.forecast} r={3} ring={1.25} />
        ))}
      </Plot>
    </ChartFrame>
  );
}
