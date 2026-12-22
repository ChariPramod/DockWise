import { useState } from 'react';
import type { QueueRange } from '../../api/client';
import { useMeta, useQueue } from '../../api/queries';
import type { QueueResponse } from '../../api/types';
import { ChartFrame, ChartLoading } from '../../components/charts/ChartFrame';
import { QueueChart } from '../../components/charts/QueueChart';
import { DateText, Figure, Num } from '../../components/Num';
import { SegmentedControl } from '../../components/SegmentedControl';
import { EmptyState, ErrorState } from '../../components/States';
import { windowDays } from '../../lib/chart';
import { formatCount, formatDate, formatDateRange, formatInteger, isMissing, parseIsoDate } from '../../lib/display';
import { cx } from '../../lib/misc';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';
import { PortSection } from './PortSection';

export type RangeId = '90d' | '1y' | 'all';

export const RANGE_OPTIONS: { value: RangeId; label: string }[] = [
  { value: '90d', label: '90 days' },
  { value: '1y', label: '1 year' },
  { value: 'all', label: 'All' },
];

/** API parameters for a history window. "All" starts at the first day in the snapshot. */
export function rangeParams(range: RangeId, firstDay: string | undefined): QueueRange {
  if (range === '90d') return { days: 90 };
  if (range === '1y') return { days: 365 };
  return firstDay ? { start: firstDay } : { days: 1100 };
}

/** The window as the end of a title: "past 90 days", "all days since July 27, 2021". */
export function rangeWords(range: RangeId, firstDay: string | undefined): string {
  if (range === '90d') return 'past 90 days';
  if (range === '1y') return 'past year';
  const since = formatDate(firstDay, { long: true });
  return since ? `all days since ${since}` : 'all days';
}

/** "16 of the 90 days had at least one ship waiting." */
function daysWithQueue({ stats, start, end }: QueueResponse): string | null {
  const { days, days_with_queue: busy, waiting_peak: peak } = stats;
  if (isMissing(days) || isMissing(busy) || days === 0) return null;
  const complete = days === windowDays(parseIsoDate(start) ?? 0, parseIsoDate(end) ?? 0);
  const all = `the ${formatInteger(days)} days${complete ? '' : ' with data'}`;
  if (busy === 0) return `None of ${all} had a ship waiting.`;
  // A ship that waited for an hour is a day with a queue whose average still reads 0.0.
  const average = busy === 1 ? 'Its daily average still rounds' : 'Their daily averages still round';
  const brief = formatCount(peak) === '0.0' ? ` ${average} to 0.0.` : '';
  return `${busy === days ? 'Every one' : formatInteger(busy)} of ${all} had at least one ship waiting.${brief}`;
}

/** Three figures of the window. On a phone they stand side by side, with short labels. */
function QueueFigures({ data, dimmed }: { data: QueueResponse; dimmed: boolean }) {
  const phone = useMediaQuery(PHONE);
  const { waiting_avg: average, waiting_peak: peak, waiting_peak_date: peakDate, at_berth_avg: berth } = data.stats;
  return (
    <ul className={cx('figures queue-figures query-view', dimmed && 'is-refreshing')}>
      <Figure as="li" size="sm" kind="waiting" label={phone ? 'Average' : 'Average waiting'} note={phone ? 'waiting' : undefined}>
        <Num waiting value={average} />
      </Figure>
      <Figure as="li" size="sm" kind="waiting" label={phone ? 'Peak' : 'Peak waiting'} note={peakDate ? <DateText iso={peakDate} /> : undefined}>
        <Num waiting value={peak} />
      </Figure>
      <Figure as="li" size="sm" kind="berth" label={phone ? 'Average' : 'Average at berth'} note={phone ? 'at berth' : undefined}>
        <Num value={berth} />
      </Figure>
    </ul>
  );
}

interface QueuePanelProps {
  slug: string;
  /** For the title of the chart until the history itself has arrived. */
  portName?: string;
}

/** How the queue of a port went: its history over 90 days, a year or the whole archive. */
export function QueuePanel({ slug, portName }: QueuePanelProps) {
  const [range, setRange] = useState<RangeId>('90d');
  const meta = useMeta();
  const queue = useQueue(slug, rangeParams(range, meta.data?.first_day));
  const { data } = queue;

  const name = data?.port ?? portName;
  const words = rangeWords(range, meta.data?.first_day);
  const title = name ? `${name} queue, ${words}` : `Queue, ${words}`;
  const control = <SegmentedControl size="sm" label="History window" options={RANGE_OPTIONS} value={range} onChange={setRange} />;
  const refreshing = queue.isPlaceholderData;

  if (!data || data.series.length === 0) {
    return (
      <PortSection title="Queue history" lede="Ships waiting and ships at berth, day by day.">
        <ChartFrame title={title} control={control} busy={refreshing}>
          {data ? (
            <EmptyState title="No days with data in this window">
              <p>The archive has no figures for this port from {formatDateRange(data.start, data.end)}. Try a longer window.</p>
            </EmptyState>
          ) : queue.isPending ? (
            <ChartLoading label="Loading the queue history" />
          ) : (
            <ErrorState error={queue.error} title="The queue history could not be loaded" onRetry={() => void queue.refetch()} />
          )}
        </ChartFrame>
      </PortSection>
    );
  }
  return (
    <PortSection
      title="Queue history"
      lede={
        <>
          {formatDateRange(data.start, data.end)}. {daysWithQueue(data)}
        </>
      }
      aside={<QueueFigures data={data} dimmed={refreshing} />}
    >
      <QueueChart data={data} title={title} control={control} busy={refreshing} />
    </PortSection>
  );
}
