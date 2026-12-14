import { useState } from 'react';
import type { QueueRange } from '../../api/client';
import { useMeta, useQueue } from '../../api/queries';
import type { QueueResponse } from '../../api/types';
import { QueueChart } from '../../components/charts/QueueChart';
import { DateText, Num } from '../../components/Num';
import { Panel } from '../../components/Panel';
import { QueryView } from '../../components/QueryView';
import { SegmentedControl } from '../../components/SegmentedControl';
import { EmptyState } from '../../components/States';
import { formatInteger } from '../../lib/display';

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

function QueueStatsView({ data }: { data: QueueResponse }) {
  const s = data.stats;
  return (
    <dl className="facts">
      <div>
        <dt>Average waiting</dt>
        <dd>
          <Num value={s.waiting_avg} />
        </dd>
      </div>
      <div>
        <dt>Peak waiting</dt>
        <dd>
          <Num value={s.waiting_peak} />
          {s.waiting_peak_date ? (
            <span className="fact-sub">
              {' '}
              on <DateText iso={s.waiting_peak_date} />
            </span>
          ) : null}
        </dd>
      </div>
      <div>
        <dt>Average at berth</dt>
        <dd>
          <Num value={s.at_berth_avg} />
        </dd>
      </div>
      <div>
        <dt>Days with at least one ship waiting</dt>
        <dd>
          <Num value={s.days_with_queue} format={formatInteger} /> of {s.days ?? data.series.length} days with data
        </dd>
      </div>
    </dl>
  );
}

export function QueuePanel({ slug }: { slug: string }) {
  const [range, setRange] = useState<RangeId>('90d');
  const meta = useMeta();
  const queue = useQueue(slug, rangeParams(range, meta.data?.first_day));
  return (
    <Panel
      title="Queue history"
      dataDate={queue.data?.end}
      dataDateLabel="Data through"
      actions={<SegmentedControl label="History window" options={RANGE_OPTIONS} value={range} onChange={setRange} />}
    >
      <QueryView query={queue} loadingLabel="Loading queue history">
        {(data) =>
          data.series.length === 0 ? (
            <EmptyState title="No days with data in this window">
              <p>
                The archive has no processed days for this port between <DateText iso={data.start} /> and <DateText iso={data.end} />.
                Try a longer window.
              </p>
            </EmptyState>
          ) : (
            <>
              <QueueStatsView data={data} />
              <QueueChart data={data} />
            </>
          )
        }
      </QueryView>
    </Panel>
  );
}
