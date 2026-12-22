import { memo, useMemo, type ReactNode } from 'react';
import type { QueuePoint, QueueResponse } from '../../api/types';
import { archiveJoins, byDay, countScale, DAILY_FROM, includesSampledDays, lineRuns, spreadLabels, timeTicks, windowDays } from '../../lib/chart';
import { formatCount, formatDateRange, formatInteger, parseIsoDate, SERIES } from '../../lib/display';
import { DateText, Num } from '../Num';
import { ChartFrame, ChartTable, type ChartFrameProps } from './ChartFrame';
import { ChartLegend, TooltipBox, TooltipRow } from './common';
import { EndLabel, Plot, PlotLine, PlotPoint, usePick, usePlotBox, usePlotScale } from './Plot';

const NOT_MEASURED = 'not measured for this day';

/** Every figure of the window, with those that the chart has no room for. */
export const QueueTable = memo(function QueueTable({ series, port }: { series: QueuePoint[]; port: string }) {
  return (
    <ChartTable
      wide
      label={`Queue history of ${port}, day by day`}
      note={
        <>
          Daily averages, newest first. {formatInteger(series.length)} days in all. Peak is the most ships waiting in any hour of the day.
        </>
      }
    >
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col" className="num-cell">Ships waiting</th>
          <th scope="col" className="num-cell">At berth</th>
          <th scope="col" className="num-cell">Peak waiting</th>
          <th scope="col" className="num-cell">Cargo waiting</th>
          <th scope="col" className="num-cell">Tankers waiting</th>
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
              <Num value={p.at_berth} />
            </td>
            <td className="num-cell">
              <Num waiting value={p.waiting_max} />
            </td>
            <td className="num-cell">
              <Num waiting value={p.waiting_cargo} />
            </td>
            <td className="num-cell">
              <Num waiting value={p.waiting_tanker} />
            </td>
            <td className="num-cell">
              <Num value={p.berth_arrivals} format={formatInteger} missing={NOT_MEASURED} />
            </td>
            <td className="num-cell">
              <Num value={p.wait_hours_mean} format={formatInteger} missing={NOT_MEASURED} />
            </td>
          </tr>
        ))}
      </tbody>
    </ChartTable>
  );
});

interface QueueChartProps extends Pick<ChartFrameProps, 'level' | 'control' | 'busy'> {
  data: QueueResponse;
  title?: string;
}

/** Ships waiting and ships at berth at one port, day by day. */
export function QueueChart({ data, title = `${data.port} queue`, level, control, busy }: QueueChartProps) {
  const from = parseIsoDate(data.start) ?? 0;
  const to = parseIsoDate(data.end) ?? 0;

  const { days, waiting, atBerth, counts, joins, broken } = useMemo(() => {
    const points = byDay(data.series);
    const times = points.map((p) => p.t);
    const wait = points.map((p) => p.waiting);
    const berth = points.map((p) => p.at_berth);
    const canJoin = archiveJoins(times);
    return {
      days: times,
      waiting: wait,
      atBerth: berth,
      counts: countScale([...wait, ...berth]),
      joins: canJoin,
      broken: lineRuns(times, wait, canJoin).length > 1 || lineRuns(times, berth, canJoin).length > 1,
    };
  }, [data.series]);

  const [boxRef, box] = usePlotBox({ height: [320, 240], right: [104, 6] });
  const scale = usePlotScale(box, from, to, counts.top);
  const ticks = useMemo(() => timeTicks(from, to, box.right - box.left), [from, to, box]);
  const pick = usePick(days);

  // The last figures are those of the last day of the window, never those of an earlier one.
  const last = days[days.length - 1] === to ? days.length - 1 : null;
  const shown = pick.index ?? last;
  const at = (values: (number | null)[], i: number | null) => (i === null ? null : (values[i] ?? null));
  const legendValue = (values: (number | null)[], isWaiting: boolean): ReactNode =>
    box.compact ? <Num waiting={isWaiting} value={at(values, shown)} missing="no figure for this day" /> : undefined;

  const lastWaiting = at(waiting, last);
  const lastBerth = at(atBerth, last);
  const ends = [
    { key: 'waiting', name: 'Waiting', value: lastWaiting, className: 'plot-end-waiting plot-end-lean' },
    { key: 'berth', name: 'At berth', value: lastBerth, className: undefined },
  ].filter((end): end is typeof end & { value: number } => end.value !== null);
  const endYs = spreadLabels(
    ends.map((end) => scale.y(end.value)),
    box.bottom,
  );

  const covered = data.stats.days ?? days.length;
  const total = windowDays(from, to);
  const dotSize = box.compact ? 1.5 : 2;
  const points = (i: number, r: number) => (
    <>
      <PlotPoint scale={scale} day={days[i] as number} value={atBerth[i]} color={SERIES.atBerth} r={r} />
      <PlotPoint scale={scale} day={days[i] as number} value={waiting[i]} color={SERIES.waiting} r={r} />
    </>
  );

  return (
    <ChartFrame
      title={title}
      level={level}
      date={data.end}
      control={control}
      busy={busy}
      legend={
        <ChartLegend
          label="Lines"
          items={[
            { label: 'Ships waiting', color: SERIES.waiting, value: legendValue(waiting, true) },
            { label: 'At berth', color: SERIES.atBerth, value: legendValue(atBerth, false) },
          ]}
        />
      }
      note={
        <>
          Daily averages of cargo ships and tankers. A ship that has waited for more than 30 days is idle and is left out.
          {covered < total ? (
            <>
              {' '}
              {formatInteger(covered)} of the {formatInteger(total)} days have data.
            </>
          ) : null}
          {includesSampledDays(from) ? (
            <>
              {' '}
              Before <DateText iso={DAILY_FROM} /> only sampled days were processed: each one has a dot.
            </>
          ) : null}
          {broken ? ' The line breaks where days are missing.' : null}
        </>
      }
      table={<QueueTable series={data.series} port={data.port} />}
    >
      <Plot
        boxRef={boxRef}
        box={box}
        scale={scale}
        name={`Ships waiting and at berth at ${data.port}, ${formatDateRange(data.start, data.end) ?? ''}`}
        unit="Ships"
        counts={counts}
        ticks={ticks}
        days={days}
        pick={pick}
        words={(i) => `Ships waiting ${formatCount(waiting[i]) ?? 'not available'}, at berth ${formatCount(atBerth[i]) ?? 'not available'}.`}
        readout={
          pick.index === null ? null : (
            <TooltipBox t={days[pick.index]}>
              <TooltipRow color={SERIES.waiting} label="Ships waiting" value={formatCount(waiting[pick.index])} waiting />
              <TooltipRow color={SERIES.atBerth} label="At berth" value={formatCount(atBerth[pick.index])} />
            </TooltipBox>
          )
        }
        front={
          <>
            {pick.index !== null ? points(pick.index, 5) : last !== null ? points(last, 4) : null}
            {box.compact
              ? null
              : ends.map((end, i) => (
                  <EndLabel key={end.key} x={box.right + 10} y={endYs[i] as number} name={end.name} value={formatCount(end.value)} className={end.className} />
                ))}
          </>
        }
      >
        {/* Ships waiting lie on top: they are what the page is about. */}
        <PlotLine scale={scale} days={days} values={atBerth} color={SERIES.atBerth} joins={joins} dots="days" dotSize={dotSize} />
        <PlotLine scale={scale} days={days} values={waiting} color={SERIES.waiting} joins={joins} dots="days" dotSize={dotSize} />
      </Plot>
    </ChartFrame>
  );
}
