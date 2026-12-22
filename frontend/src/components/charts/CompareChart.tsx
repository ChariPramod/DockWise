import { memo, useMemo } from 'react';
import { archiveJoins, countScale, DAILY_FROM, includesSampledDays, lineRuns, markerDays, spreadLabels, timeTicks } from '../../lib/chart';
import { DAY_MS, formatCount, formatDateRange, formatInteger, isMissing, parseIsoDate, toIsoDate, type SeriesShape } from '../../lib/display';
import { DateText, Num } from '../Num';
import { ChartFrame, ChartTable, type ChartFrameProps } from './ChartFrame';
import { ChartLegend, Marker, portLook, TooltipBox, TooltipRow } from './common';
import { EndLabel, Plot, PlotLine, usePick, usePlotBox, usePlotScale, type PlotScale } from './Plot';

export interface CompareSeries {
  key: string;
  label: string;
  /** Colour and shape slot, fixed per port while it stays selected. */
  slot: number;
  points: { date: string; value: number | null }[];
}

interface Line extends Omit<CompareSeries, 'points'> {
  color: string;
  symbol: SeriesShape;
  /** One value per day of the chart. */
  values: (number | null)[];
}

const END_LABELS = 124;
/** An upper estimate of the width of a letter at 12px: the label is drawn after the plot is laid out. */
const LETTER = 6.6;

const Markers = memo(function Markers({ line, days, scale, minGap }: { line: Line; days: readonly number[]; scale: PlotScale; minGap: number }) {
  const pxPerDay = scale.x(DAY_MS) - scale.x(0);
  return markerDays(days, line.values, pxPerDay, minGap).map((i) => (
    <Marker key={i} shape={line.symbol} color={line.color} x={scale.x(days[i] as number)} y={scale.y(line.values[i] as number)} />
  ));
});

const CompareTable = memo(function CompareTable({ lines, days, unit, waiting }: { lines: readonly Line[]; days: readonly number[]; unit: string; waiting: boolean }) {
  return (
    <ChartTable
      wide={lines.length > 2}
      label={`${unit} at ${listNames(lines)}, day by day`}
      note={`${unit}, daily average. Newest first. ${formatInteger(days.length)} days in all.`}
    >
      <thead>
        <tr>
          <th scope="col">Date</th>
          {lines.map((line) => (
            <th key={line.key} scope="col" className="num-cell">
              {line.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {days
          .map((t, i) => (
            <tr key={t}>
              <th scope="row">
                <DateText iso={toIsoDate(t)} />
              </th>
              {lines.map((line) => (
                <td key={line.key} className="num-cell">
                  <Num waiting={waiting} value={line.values[i]} missing="no figure for this day" />
                </td>
              ))}
            </tr>
          ))
          .reverse()}
      </tbody>
    </ChartTable>
  );
});

function listNames(lines: readonly { label: string }[]): string {
  const names = lines.map((line) => line.label);
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

interface CompareChartProps extends Pick<ChartFrameProps, 'level' | 'control' | 'busy'> {
  series: CompareSeries[];
  start: string;
  end: string;
  /** What is counted: the figures of waiting ships are italic. */
  measure: 'waiting' | 'at_berth';
  /** "Ships waiting, past 90 days". */
  title: string;
}

/** The history of two to four ports on one axis, each with its own colour and marker shape. */
export function CompareChart({ series, start, end, measure, title, level, control, busy }: CompareChartProps) {
  const from = parseIsoDate(start) ?? 0;
  const to = parseIsoDate(end) ?? 0;
  const waiting = measure === 'waiting';
  const unit = waiting ? 'Ships waiting' : 'Ships at berth';

  const { days, lines, counts, joins, broken } = useMemo(() => {
    const known = series.map((s) => new Map(s.points.map((p) => [parseIsoDate(p.date), p.value])));
    const times = [...new Set(known.flatMap((m) => [...m.keys()]))].filter((t): t is number => t !== null).sort((a, b) => a - b);
    const drawn = series.map(({ key, label, slot }, i): Line => ({ key, label, slot, ...portLook(slot), values: times.map((t) => known[i]?.get(t) ?? null) }));
    const canJoin = archiveJoins(times);
    return {
      days: times,
      lines: drawn,
      counts: countScale(drawn.flatMap((line) => line.values)),
      joins: canJoin,
      broken: drawn.some((line) => lineRuns(times, line.values, canJoin).length > 1),
    };
  }, [series]);

  // Only a figure of the last day of the window is a last figure.
  const last = days[days.length - 1] === to ? days.length - 1 : null;
  const ends = lines.flatMap((line) => {
    const value = last === null ? null : line.values[last];
    return isMissing(value) ? [] : [{ line, value }];
  });
  const labelWidth = Math.max(0, ...ends.map(({ line, value }) => (line.label.length + (formatCount(value)?.length ?? 0)) * LETTER + 5));

  const [boxRef, box] = usePlotBox({ height: [340, 240], right: [Math.max(END_LABELS, Math.ceil(labelWidth) + 12), 8] });
  const scale = usePlotScale(box, from, to, counts.top);
  const ticks = useMemo(() => timeTicks(from, to, box.right - box.left), [from, to, box]);
  const pick = usePick(days);
  const shown = pick.index ?? last;
  const endYs = spreadLabels(
    ends.map(({ value }) => scale.y(value)),
    box.bottom,
  );

  return (
    <ChartFrame
      title={title}
      level={level}
      date={end}
      control={control}
      busy={busy}
      legend={
        <ChartLegend
          label="Ports"
          items={lines.map((line) => ({
            label: line.label,
            color: line.color,
            symbol: line.symbol,
            value: box.compact ? <Num waiting={waiting} value={shown === null ? null : line.values[shown]} missing="no figure for this day" /> : undefined,
          }))}
        />
      }
      note={
        <>
          Daily averages. Each port keeps its colour and shape while it is on the page.
          {includesSampledDays(from) ? (
            <>
              {' '}
              Before <DateText iso={DAILY_FROM} /> only sampled days were processed.
            </>
          ) : null}
          {broken ? ' A line breaks where days are missing.' : null}
        </>
      }
      table={<CompareTable lines={lines} days={days} unit={unit} waiting={waiting} />}
    >
      <Plot
        boxRef={boxRef}
        box={box}
        scale={scale}
        name={`${unit} at ${listNames(lines)}, ${formatDateRange(start, end) ?? ''}`}
        unit={unit}
        counts={counts}
        ticks={ticks}
        days={days}
        pick={pick}
        flipAt={0.5}
        words={(i) => `${unit}: ${lines.map((line) => `${line.label} ${formatCount(line.values[i]) ?? 'not available'}`).join(', ')}.`}
        readout={
          pick.index === null ? null : (
            <TooltipBox t={days[pick.index]}>
              {lines.map((line) => (
                <TooltipRow
                  key={line.key}
                  color={line.color}
                  symbol={line.symbol}
                  label={line.label}
                  value={formatCount(line.values[pick.index as number])}
                  waiting={waiting}
                />
              ))}
            </TooltipBox>
          )
        }
        front={
          <>
            {pick.index === null
              ? lines.map((line) => <Markers key={line.key} line={line} days={days} scale={scale} minGap={box.compact ? 45 : 50} />)
              : lines.map((line) => {
                  const value = line.values[pick.index as number];
                  return isMissing(value) ? null : (
                    <Marker key={line.key} shape={line.symbol} color={line.color} x={scale.x(days[pick.index as number] as number)} y={scale.y(value)} />
                  );
                })}
            {box.compact
              ? null
              : ends.map(({ line, value }, i) => (
                  <EndLabel
                    key={line.key}
                    x={box.right + 12}
                    y={endYs[i] as number}
                    name={<tspan className="plot-end-port">{line.label}</tspan>}
                    value={formatCount(value)}
                    className={waiting ? 'plot-end-waiting' : undefined}
                  />
                ))}
          </>
        }
      >
        {lines.map((line) => (
          <PlotLine key={line.key} scale={scale} days={days} values={line.values} color={line.color} joins={joins} dotSize={2.5} />
        ))}
      </Plot>
    </ChartFrame>
  );
}
