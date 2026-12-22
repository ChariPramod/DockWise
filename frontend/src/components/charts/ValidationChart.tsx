import { memo, useMemo, type ReactNode } from 'react';
import type { ValidationPoint } from '../../api/types';
import { byDay, countScale, DAILY_FROM, monthTicks, spreadLabels, within } from '../../lib/chart';
import { formatCount, formatDateRange, formatInteger, INK, isMissing, parseIsoDate, SERIES, toIsoDate } from '../../lib/display';
import { DateText, Num } from '../Num';
import { EmptyState } from '../States';
import { ChartFrame, ChartTable, type ChartFrameProps } from './ChartFrame';
import { ChartLegend, TooltipBox, TooltipRow } from './common';
import { EndLabel, Plot, PlotLine, PlotPoint, usePick, usePlotBox, usePlotScale } from './Plot';

const VALIDATION_STEPS = [1, 2, 5, 10, 25, 50, 100, 200] as const;
/** The official count comes about once a week. */
const threeWeeks = within(21);
const HELD_OUT_FROM = parseIsoDate(DAILY_FROM) as number;

const ValidationTable = memo(function ValidationTable({ place, rows }: { place: string; rows: readonly { t: number; official: number | null; ours: number | null }[] }) {
  return (
    <ChartTable
      label={`Our count and the official one, ${place}`}
      note={`Container ships waiting. Newest first. ${formatInteger(rows.length)} dates in all.`}
    >
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col" className="num-cell">Official</th>
          <th scope="col" className="num-cell">Ours</th>
        </tr>
      </thead>
      <tbody>
        {[...rows].reverse().map((row) => (
          <tr key={row.t}>
            <th scope="row">
              <DateText iso={toIsoDate(row.t)} />
            </th>
            <td className="num-cell">
              <Num value={row.official} format={formatInteger} missing="no official count for this day" />
            </td>
            <td className="num-cell">
              <Num waiting value={row.ours} missing="no count of ours for this day" />
            </td>
          </tr>
        ))}
      </tbody>
    </ChartTable>
  );
});

interface ValidationChartProps extends Pick<ChartFrameProps, 'level' | 'control' | 'busy'> {
  /** The place in the title and in the name of the chart: "Savannah", "All US ports". */
  port: string;
  points: ValidationPoint[];
  /** `held-out` starts in 2024: the dates that were not used to set our counting rules. */
  period?: 'all' | 'held-out';
  title?: string;
  note?: ReactNode;
  /** Off where the page has a title of its own: then only the legend and the plot are drawn. */
  frame?: boolean;
}

/** Container ships waiting: the official count of the BTS against ours. */
export function ValidationChart({ port, points, period = 'all', title, note, frame = true, level, control, busy }: ValidationChartProps) {
  const heldOut = period === 'held-out';
  const { rows, days, official, ours, counts } = useMemo(() => {
    const kept = byDay(points)
      .filter((p) => !heldOut || p.t >= HELD_OUT_FROM)
      .map((p) => ({ t: p.t, official: p.bts_awaiting_berth, ours: p.waiting_container_mean ?? null }))
      .filter((p) => !isMissing(p.official) || !isMissing(p.ours));
    const series = (key: 'official' | 'ours') => {
      // A date that lacks one figure is skipped in that line, not a break in it.
      const known = kept.filter((p) => !isMissing(p[key]));
      return { days: known.map((p) => p.t), values: known.map((p) => p[key]) };
    };
    return {
      rows: kept,
      days: kept.map((p) => p.t),
      official: series('official'),
      ours: series('ours'),
      counts: countScale(
        kept.flatMap((p) => [p.official, p.ours]),
        5,
        VALIDATION_STEPS,
      ),
    };
  }, [points, heldOut]);

  const from = heldOut ? HELD_OUT_FROM : (days[0] ?? 0);
  const to = days[days.length - 1] ?? from;
  const [boxRef, box] = usePlotBox({ height: [300, 240], right: [92, 8] });
  const scale = usePlotScale(box, from, to, counts.top);
  const ticks = useMemo(() => {
    const labelEvery = heldOut && !box.compact ? [6, 12, 24] : [12, 24];
    return monthTicks(from, to, box.right - box.left, { labelEvery, minGap: 84, minorEvery: 3 });
  }, [from, to, heldOut, box]);
  const pick = usePick(days);
  const heading = title ?? `${port}, our count against the official one`;

  if (!ours.days.length || !official.days.length) {
    const empty = <EmptyState title="No dates to compare">There are no days with both counts for {port}.</EmptyState>;
    return frame ? (
      <ChartFrame title={heading} level={level} control={control}>
        {empty}
      </ChartFrame>
    ) : (
      empty
    );
  }

  const latest = rows.findLast((row) => !isMissing(row.official) && !isMissing(row.ours));
  const row = pick.index === null ? null : rows[pick.index];
  const lastOf = (line: { days: number[]; values: (number | null)[] }) => ({ t: line.days[line.days.length - 1] as number, value: line.values[line.values.length - 1] as number });
  const lastOfficial = lastOf(official);
  const lastOurs = lastOf(ours);
  const [officialY, oursY] = spreadLabels([scale.y(lastOfficial.value), scale.y(lastOurs.value)], box.bottom - 8, 'middle') as [number, number];
  const boundary = !heldOut && from < HELD_OUT_FROM && to > HELD_OUT_FROM ? scale.x(HELD_OUT_FROM) : null;
  const legendValue = (value: ReactNode) => (box.compact ? value : undefined);

  const legend = (
    <ChartLegend
      label="Lines"
      items={[
        {
          label: 'Official BTS count',
          color: SERIES.bts,
          value: legendValue(<Num value={row ? row.official : lastOfficial.value} format={formatInteger} missing="no official count for this day" />),
        },
        {
          label: 'DockWise count',
          color: SERIES.aisContainer,
          value: legendValue(<Num waiting value={row ? row.ours : lastOurs.value} missing="no count of ours for this day" />),
        },
      ]}
    />
  );
  const plot = (
    <Plot
      boxRef={boxRef}
      box={box}
      scale={scale}
      name={`Container ships waiting, our count against the official one, ${port}, ${formatDateRange(toIsoDate(days[0] as number), toIsoDate(to)) ?? ''}`}
      unit="Container ships waiting"
      counts={counts}
      ticks={ticks}
      days={days}
      pick={pick}
      words={(i) => `Official ${formatInteger(rows[i]?.official) ?? 'not available'}, ours ${formatCount(rows[i]?.ours) ?? 'not available'}.`}
      readout={
        row ? (
          <TooltipBox t={row.t}>
            <TooltipRow color={SERIES.bts} label="Official" value={formatInteger(row.official)} />
            <TooltipRow color={SERIES.aisContainer} label="Ours" value={formatCount(row.ours)} waiting />
          </TooltipBox>
        ) : null
      }
      front={
        <>
          {row ? (
            <>
              <PlotPoint scale={scale} day={row.t} value={row.official} color={SERIES.bts} r={5} />
              <PlotPoint scale={scale} day={row.t} value={row.ours} color={SERIES.aisContainer} r={5} />
            </>
          ) : null}
          {box.compact ? null : (
            <>
              <EndLabel x={box.right + 10} y={officialY} name="Official" value={formatInteger(lastOfficial.value)} />
              <EndLabel x={box.right + 10} y={oursY} name="Ours" value={formatCount(lastOurs.value)} className="plot-end-lean" />
            </>
          )}
        </>
      }
    >
      {boundary === null ? null : (
        <>
          <path d={`M${boundary} ${box.top}V${box.bottom}`} stroke={INK.axis} strokeDasharray="2 3" />
          {row ? null : (
            <text x={boundary + 7} y={box.top + 16} className="plot-text">
              {box.compact ? 'Not used for our rules' : 'Not used to set our counting rules'}
            </text>
          )}
        </>
      )}
      <PlotLine scale={scale} days={official.days} values={official.values} color={SERIES.bts} joins={threeWeeks} />
      <PlotLine scale={scale} days={ours.days} values={ours.values} color={SERIES.aisContainer} joins={threeWeeks} />
    </Plot>
  );

  if (!frame) {
    return (
      <div className="chart">
        {legend}
        {plot}
      </div>
    );
  }
  return (
    <ChartFrame
      title={heading}
      level={level}
      date={latest ? toIsoDate(latest.t) : undefined}
      dateLabel="Latest day compared"
      control={control}
      busy={busy}
      legend={legend}
      note={note}
      table={<ValidationTable place={port} rows={rows} />}
    >
      {plot}
    </ChartFrame>
  );
}
