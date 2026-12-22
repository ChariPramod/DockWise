import { useState } from 'react';
import { isApiError } from '../../api/client';
import { useMeta, useQueues } from '../../api/queries';
import type { QueueResponse } from '../../api/types';
import { ChartFrame, ChartLoading } from '../../components/charts/ChartFrame';
import { CompareChart, type CompareSeries } from '../../components/charts/CompareChart';
import { SegmentedControl } from '../../components/SegmentedControl';
import { EmptyState, ErrorState } from '../../components/States';
import { formatDateRange } from '../../lib/display';
import { RANGE_OPTIONS, rangeParams, rangeWords, type RangeId } from '../port/QueuePanel';

const MEASURES = [
  { value: 'waiting', label: 'Waiting' },
  { value: 'at_berth', label: 'At berth' },
] as const;
type Measure = (typeof MEASURES)[number]['value'];

type Histories = Record<string, QueueResponse>;

interface HistoryChartProps {
  selected: readonly string[];
  slots: Record<string, number>;
  names: ReadonlyMap<string, string>;
}

/** The history of the chosen ports on one chart, with its two switches. */
export function HistoryChart({ selected, slots, names }: HistoryChartProps) {
  const [range, setRange] = useState<RangeId>('90d');
  const [measure, setMeasure] = useState<Measure>('waiting');
  const meta = useMeta();
  const queues = useQueues([...selected], rangeParams(range, meta.data?.first_day));

  const queries = selected.flatMap((key, i) => {
    const query = queues[i];
    return query ? [{ key, query }] : [];
  });
  // A name that no port has is no failure. The page says so beside the figures.
  const failed = queries.filter(({ query }) => query.isError && !query.data && !isApiError(query.error, 'not_found'));
  const pending = queries.some(({ query }) => query.isPending);
  const arrived: Histories = Object.fromEntries(queries.flatMap(({ key, query }) => (query.data ? [[key, query.data]] : [])));

  // The histories of the last window that was complete. They stay on screen, dimmed, while
  // those of another window load, so that the chart never mixes two windows.
  const [complete, setComplete] = useState<Histories>({});
  if (!pending && Object.keys(arrived).some((key) => arrived[key] !== complete[key])) setComplete(arrived);
  const have = (histories: Histories) => selected.filter((key) => histories[key]);
  const stale = pending && have(complete).length > have(arrived).length;
  const shown = stale ? complete : arrived;

  const drawn = have(shown);
  const window = shown[drawn[0] ?? ''];
  const series = drawn.map((key): CompareSeries => {
    const history = shown[key] as QueueResponse;
    return {
      key,
      label: history.port,
      slot: slots[key] ?? 0,
      points: history.series.map((point) => ({ date: point.date, value: point[measure] })),
    };
  });

  const title = `${measure === 'waiting' ? 'Ships waiting' : 'Ships at berth'}, ${rangeWords(range, meta.data?.first_day)}`;
  const control = (
    <>
      <SegmentedControl size="sm" label="Measure" options={MEASURES} value={measure} onChange={setMeasure} />
      <SegmentedControl size="sm" label="History window" options={RANGE_OPTIONS} value={range} onChange={setRange} />
    </>
  );
  const errors = failed.map(({ key, query }) => (
    <ErrorState
      key={key}
      error={query.error}
      title={`The history of ${names.get(key) ?? key} could not be loaded`}
      onRetry={() => void query.refetch()}
    />
  ));

  if (window && series.some((line) => line.points.length)) {
    return (
      <>
        {errors}
        <CompareChart series={series} start={window.start} end={window.end} measure={measure} title={title} control={control} busy={stale} />
      </>
    );
  }
  return (
    <ChartFrame title={title} control={control}>
      {errors}
      {pending ? (
        <ChartLoading label="Loading the queue history" />
      ) : window ? (
        <EmptyState title="No days with data in this window">
          <p>The archive has no figures for these ports from {formatDateRange(window.start, window.end)}. Try a longer window.</p>
        </EmptyState>
      ) : null}
    </ChartFrame>
  );
}
