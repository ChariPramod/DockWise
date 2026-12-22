import type { CompareRow } from '../../api/types';
import { formatCount, isMissing, statusMeta } from '../../lib/display';

const NUMBERS: Record<number, string> = { 2: 'two', 3: 'three', 4: 'four' };

/** From this ratio of the largest to the smallest median, the ports are said to differ in size. */
const NOT_THE_SAME_SIZE = 1.5;

const of = (row: CompareRow) => `${row.port}’s`;

/** "a, b, and c"; "a, and b". */
function inOneSentence(parts: readonly string[]): string {
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}

/**
 * Why the higher line is not the worse queue, said with the figures of the chosen ports.
 * A port without a figure is left out of the sentence that needs it. The status is the
 * word the API sent, and nothing here depends on the window of the chart.
 */
export function JudgedByPast({ rows, windowDays }: { rows: readonly CompareRow[]; windowDays: number }) {
  const withMedian = rows.filter((row) => !isMissing(row.normal.waiting_median));
  const medians = withMedian.map((row) => row.normal.waiting_median as number);
  const largest = Math.max(...medians);
  const smallest = Math.min(...medians);
  const differ = medians.length > 1 && largest > 0 && largest >= NOT_THE_SAME_SIZE * smallest;
  const counted = rows.filter((row) => !isMissing(row.waiting) && statusMeta(row.status, row.monitored).rank >= 0);

  return (
    <>
      {withMedian.length ? (
        <p>
          {differ ? `These ${withMedian.length === rows.length ? `${NUMBERS[rows.length] ?? ''} ` : ''}ports are not the same size. ` : null}
          {withMedian
            .map((row, i) => {
              const median = formatCount(row.normal.waiting_median);
              return i === 0 ? `${of(row)} median over the past year is ${median} ships waiting.` : `${of(row)} is ${median}.`;
            })
            .join(' ')}
        </p>
      ) : null}
      <p>
        {differ ? 'So the higher line is not the worse queue. ' : null}
        We compare each port with its own past {windowDays} days, never with the other {rows.length > 2 ? 'ports' : 'port'}.
      </p>
      {counted.length ? (
        <p className="compare-verdict">
          By that measure{' '}
          {inOneSentence(counted.map((row) => `${of(row)} ${formatCount(row.waiting)} is ${statusMeta(row.status, row.monitored).label.toLowerCase()}`))}.
        </p>
      ) : null}
    </>
  );
}
