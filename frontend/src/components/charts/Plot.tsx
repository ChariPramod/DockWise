import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { lineRuns, loneDays, nearestDay, type AxisTick, type CountScale } from '../../lib/chart';
import { DAY_MS, formatDate, INK, isMissing, toIsoDate } from '../../lib/display';
import { useLiveRegion } from './liveRegion';

/*
 * The drawing that the four charts share: a measured box, one count axis from 0, a time
 * axis, and one day that can be picked with the pointer, a tap or the arrow keys. It is
 * plain SVG in px. The box is measured and drawn again, never scaled, so that text and
 * lines keep their size.
 */

/** Under this width there are no labels at the line ends: the legend has the figures. */
const COMPACT_BELOW = 560;
/** Until the box is measured, and where nothing can be (tests): the width of the drawing. */
const DRAWN_WIDTH = 948;

const LEFT = 32;
const TOP = 26;

export interface PlotBox {
  width: number;
  height: number;
  /** A phone, or any other narrow place. */
  compact: boolean;
  left: number;
  right: number;
  top: number;
  /** The height of the time axis. */
  bottom: number;
}

interface BoxOptions {
  /** Height of the drawing, wide and compact. */
  height: [number, number];
  /** Room right of the plot, wide and compact. */
  right: [number, number];
  /** Room under the time axis. */
  bottom?: number;
}

/** Measures the element that `ref` is put on, and says where the plot lies in it. */
export function usePlotBox({ height, right, bottom = 30 }: BoxOptions) {
  const ref = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () => setMeasured(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const width = measured || DRAWN_WIDTH;
  const compact = width < COMPACT_BELOW;
  const [tall, low] = height;
  const [wideRight, compactRight] = right;
  const box = useMemo<PlotBox>(() => {
    const h = compact ? low : tall;
    return { width, height: h, compact, left: LEFT, right: width - (compact ? compactRight : wideRight), top: TOP, bottom: h - bottom };
  }, [width, compact, low, tall, compactRight, wideRight, bottom]);
  return [ref, box] as const;
}

export interface PlotScale {
  x: (t: number) => number;
  y: (value: number) => number;
}

/** From days and counts to px. `inset` keeps the first day clear of the axis start. */
export function usePlotScale(box: PlotBox, from: number, to: number, top: number, inset = 0): PlotScale {
  return useMemo(() => {
    const start = box.left + inset;
    const span = Math.max(DAY_MS, to - from);
    return {
      x: (t) => start + ((t - from) / span) * (box.right - start),
      y: (value) => box.bottom - (value / top) * (box.bottom - box.top),
    };
  }, [box, from, to, top, inset]);
}

export interface Pick {
  /** Position of the picked day in the days of the chart, or null. */
  index: number | null;
  set: (day: number | null, by: PickedBy) => void;
  by: PickedBy | null;
}
type PickedBy = 'pointer' | 'tap' | 'keys';

/** The day whose figures a chart shows. It is kept by its date, so another window drops it. */
export function usePick(days: readonly number[]): Pick {
  const [picked, setPicked] = useState<{ day: number; by: PickedBy } | null>(null);
  const index = picked ? days.indexOf(picked.day) : -1;
  return {
    index: index < 0 ? null : index,
    by: index < 0 ? null : (picked?.by ?? null),
    set: (day, by) => setPicked((now) => (day === null ? null : now?.day === day && now.by === by ? now : { day, by })),
  };
}

interface PlotProps {
  /** The element whose width is measured, from usePlotBox. */
  boxRef: RefObject<HTMLDivElement | null>;
  box: PlotBox;
  scale: PlotScale;
  /** What the chart shows, where and for which dates. */
  name: string;
  /** What the count axis counts: "Ships waiting". */
  unit: string;
  counts: CountScale;
  ticks: readonly AxisTick[];
  /** The days that can be picked, in order. */
  days: readonly number[];
  pick: Pick;
  /** The figures of one day in words, for screen readers. The date is added. */
  words: (index: number) => string;
  /** The rows of the readout. On a phone there is none: the legend shows the figures. */
  readout: ReactNode;
  /** From which share of the plot the readout stands left of the pointer. */
  flipAt?: number;
  /** The grid and the axis lie under these, the pointer line over them. */
  children: ReactNode;
  /** Over the pointer line: the points of the picked day, labels. */
  front?: ReactNode;
}

const KEYS: Record<string, (index: number | null, last: number) => number> = {
  // With nothing picked yet the keys come in from the two ends.
  ArrowLeft: (index, last) => (index === null ? last : Math.max(0, index - 1)),
  ArrowRight: (index, last) => (index === null ? 0 : Math.min(last, index + 1)),
  Home: () => 0,
  End: (_, last) => last,
};

export function Plot({ boxRef, box, scale, name, unit, counts, ticks, days, pick, words, readout, flipAt = 0.55, children, front }: PlotProps) {
  const speak = useLiveRegion();
  const hintId = useId();
  const pointerType = useRef('mouse');
  const { index, by, set } = pick;
  const day = index === null ? null : (days[index] as number);

  // A tap outside the plot puts the last day back.
  useEffect(() => {
    if (by !== 'tap') return undefined;
    const onDown = (event: Event) => {
      if (!boxRef.current?.contains(event.target as Node)) set(null, 'tap');
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  });

  const choose = (i: number, how: PickedBy) => {
    const t = days[i];
    if (t === undefined) return;
    set(t, how);
    if (how !== 'pointer') speak(`${formatDate(toIsoDate(t)) ?? ''}. ${words(i)}`);
  };
  const nearest = (clientX: number) => {
    const x = clientX - (boxRef.current?.getBoundingClientRect().left ?? 0);
    const [first = 0] = days;
    const last = days[days.length - 1] ?? 0;
    const width = scale.x(last) - scale.x(first);
    return nearestDay(days, width > 0 ? first + ((x - scale.x(first)) / width) * (last - first) : first);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && index !== null) {
      set(null, 'keys');
      speak('');
      return;
    }
    const move = KEYS[event.key];
    if (!move || event.altKey || event.ctrlKey || event.metaKey || !days.length) return;
    event.preventDefault();
    choose(move(index, days.length - 1), 'keys');
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') choose(nearest(event.clientX), 'pointer');
  };

  const x = day === null ? 0 : scale.x(day);
  const flipped = x - box.left > flipAt * (box.right - box.left);

  return (
    <>
      {/* The arrow keys are the chart's own here, which is what this role tells a screen reader. */}
      {/* eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions */}
      <div
        ref={boxRef}
        className="plot"
        style={{ height: box.height }}
        role="application"
        aria-roledescription="chart"
        aria-label={name}
        aria-describedby={hintId}
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          pointerType.current = event.pointerType;
        }}
        onPointerMove={onPointerMove}
        onPointerLeave={() => {
          if (by === 'pointer') set(null, 'pointer');
        }}
        onClick={(event) => {
          if (pointerType.current === 'touch') choose(nearest(event.clientX), 'tap');
        }}
        onBlur={() => {
          set(null, 'keys');
          speak('');
        }}
      >
        <svg width={box.width} height={box.height} aria-hidden="true" focusable="false">
          <Axes box={box} scale={scale} counts={counts} ticks={ticks} />
          {children}
          {day === null ? null : <path d={`M${x} ${box.top}V${box.bottom}`} stroke={INK.pointer} />}
          {front}
          {box.compact && day !== null ? (
            <PickedDate day={day} x={x} box={box} unit={unit} />
          ) : (
            <text x="0" y="12" className="plot-text">
              {unit}
            </text>
          )}
        </svg>
        {day === null || box.compact ? null : (
          <div className="plot-readout" aria-hidden="true" style={{ top: box.top + 4, ...(flipped ? { right: box.width - x + 12 } : { left: x + 12 }) }}>
            {readout}
          </div>
        )}
      </div>
      <p id={hintId} hidden>
        The left and right arrow keys read the figures day by day.
      </p>
    </>
  );
}

/** Half the width of a full date in the mono face at 11px. */
const HALF_DATE = 41;

/** On a phone the date stands over the pointer line, so that nothing moves when a day is picked. */
function PickedDate({ day, x, box, unit }: { day: number; x: number; box: PlotBox; unit: string }) {
  const center = Math.min(Math.max(x, HALF_DATE), box.width - HALF_DATE);
  // About 6px for a letter of the small text.
  const clear = center - HALF_DATE > unit.length * 6 + 12;
  return (
    <>
      {clear ? (
        <text x="0" y="12" className="plot-text">
          {unit}
        </text>
      ) : null}
      <text x={center} y="12" textAnchor="middle" className="plot-date plot-date-picked">
        {formatDate(toIsoDate(day))}
      </text>
    </>
  );
}

const Axes = memo(function Axes({ box, scale, counts, ticks }: { box: PlotBox; scale: PlotScale; counts: CountScale; ticks: readonly AxisTick[] }) {
  const steps = Array.from({ length: Math.round(counts.top / counts.step) + 1 }, (_, i) => i * counts.step);
  return (
    <>
      {steps.map((value) => (
        <g key={value}>
          {value > 0 ? <path d={`M${box.left} ${scale.y(value)}H${box.right}`} stroke={INK.grid} /> : null}
          <text x={box.left - 8} y={scale.y(value)} dy="0.35em" textAnchor="end" className="plot-text plot-step">
            {value.toLocaleString('en-US')}
          </text>
        </g>
      ))}
      <path d={`M${box.left} ${box.bottom}H${box.right}`} stroke={INK.axis} />
      {ticks.map((tick) => (
        <path key={tick.t} d={`M${scale.x(tick.t)} ${box.bottom}v${tick.label ? 9 : 4}`} stroke={INK.axis} />
      ))}
      {ticks.map((tick) => (tick.label ? <TickLabel key={tick.t} tick={tick} x={scale.x(tick.t)} box={box} /> : null))}
    </>
  );
});

function TickLabel({ tick, x, box }: { tick: AxisTick; x: number; box: PlotBox }) {
  // A label that would reach over the end of the axis starts or ends at its tick instead.
  let anchor = tick.align ?? 'middle';
  if (anchor === 'middle' && x - box.left < 20) anchor = 'start';
  if (anchor === 'middle' && box.width - x < 28) anchor = 'end';
  return (
    <text textAnchor={anchor} x={x} y={box.bottom + 24} className="plot-date">
      {tick.label}
      {tick.note ? (
        <tspan x={x} dy="16" className="plot-text">
          {tick.note}
        </tspan>
      ) : null}
    </text>
  );
}

interface PlotLineProps {
  scale: PlotScale;
  days: readonly number[];
  values: readonly (number | null)[];
  color: string;
  joins: (from: number, to: number) => boolean;
  /** A dot on every day that stands alone: "days" on each, "runs" only where the line has no length. */
  dots?: 'days' | 'runs';
  dotSize?: number;
}

/** One series: a 2px line that stops where figures are missing. */
export const PlotLine = memo(function PlotLine({ scale, days, values, color, joins, dots = 'runs', dotSize = 2 }: PlotLineProps) {
  const runs = lineRuns(days, values, joins);
  const point = (i: number) => `${round(scale.x(days[i] as number))} ${round(scale.y(values[i] as number))}`;
  const d = runs.map((run) => (run.length > 1 ? `M${run.map(point).join('L')}` : '')).join('');
  const lone = dots === 'days' ? loneDays(days, values) : runs.flatMap((run) => (run.length === 1 ? run : []));
  return (
    <g>
      {d ? <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /> : null}
      {lone.map((i) => (
        <circle key={i} cx={round(scale.x(days[i] as number))} cy={round(scale.y(values[i] as number))} r={dotSize} fill={color} />
      ))}
    </g>
  );
});

const round = (value: number) => Math.round(value * 100) / 100;

/** A round point with a ring in the page colour. */
export function PlotPoint({ scale, day, value, color, r = 4, ring = 2 }: { scale: PlotScale; day: number; value: number | null | undefined; color: string; r?: number; ring?: number }) {
  if (isMissing(value)) return null;
  return <circle cx={scale.x(day)} cy={scale.y(value)} r={r + ring / 2} fill={color} stroke={INK.surface} strokeWidth={ring} />;
}

interface EndLabelProps {
  x: number;
  y: number;
  name: ReactNode;
  value: string | null;
  className?: string;
}

/** The name of a line and its last figure, at its right end. */
export function EndLabel({ x, y, name, value, className }: EndLabelProps) {
  return (
    <text x={x} y={y} dy="0.35em" className={`plot-end ${className ?? ''}`}>
      {name}
      <tspan dx="5" className="plot-end-value">
        {value}
      </tspan>
    </text>
  );
}
