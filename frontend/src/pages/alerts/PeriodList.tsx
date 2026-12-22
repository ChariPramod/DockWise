import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Anomaly } from '../../api/types';
import { FlaggedPeriod, hasThreshold, PeriodDates, periodNote } from '../../components/FlaggedPeriod';
import { Num } from '../../components/Num';
import { ErrorState } from '../../components/States';
import { NoFigure } from '../../components/Term';
import { ThresholdBar } from '../../components/ThresholdBar';
import { formatInteger, isMissing, sentence } from '../../lib/display';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { monthName, monthNote } from './months';
import { periodKey, type PeriodListView, type VisibleMonth } from './usePeriodList';

/** From here on the six columns have room. Below, each period is a block of its own. */
const TABLE = '(min-width: 900px)';

interface MonthsProps {
  view: PeriodListView;
  /** Registry key of a port to the address of its page. */
  linkFor: (key: string) => string;
}

function MonthButton({ view, month }: { view: PeriodListView; month: VisibleMonth }) {
  return (
    <button type="button" className="button button-outline" onClick={() => view.openMonth(month)}>
      Show {formatInteger(month.hidden)} more in {monthName(month.key, false)}
    </button>
  );
}

function TableRow({ period, to, linkRef }: { period: Anomaly; to: string; linkRef: PeriodListView['linkRef'] }) {
  return (
    <div role="row" className="period-row" data-period={periodKey(period)}>
      <div role="cell" className="period-dates">
        <PeriodDates period={period} />
        <span className="period-note">{periodNote(period)}</span>
      </div>
      <div role="rowheader" className="period-port">
        <Link ref={linkRef} to={to} className="stretched-link">
          {period.port}
        </Link>
      </div>
      {hasThreshold(period) ? (
        <>
          <div role="cell" className="period-peak">
            {isMissing(period.observed) ? <NoFigure text="The peak of this period is not recorded." /> : <Num value={period.observed} waiting />}
          </div>
          <ThresholdBar peak={period.observed} threshold={period.expected} className="period-bar" />
          <div role="cell" className="period-threshold">
            {isMissing(period.expected) ? <NoFigure text="The threshold of this period is not recorded." /> : <Num value={period.expected} />}
          </div>
          <div role="cell" className={period.event ? 'period-event' : 'period-event muted'}>
            {period.event ?? 'No listed event'}
          </div>
        </>
      ) : (
        // A kind without a threshold: its two figures are not a peak and a limit, so its sentence says it.
        <div role="cell" aria-colspan={3} className="period-event period-explained">
          {sentence(period.explanation)}
          {period.event ? ` Coincides with ${period.event}.` : ''}
        </div>
      )}
    </div>
  );
}

/** Rows are links as a whole and laid out as boxes, which a table row cannot be in every browser: hence the roles. */
function PeriodTable({ view, linkFor }: MonthsProps) {
  return (
    <div role="table" className="period-table" aria-label="Flagged periods, newest first">
      <div role="rowgroup">
        <div role="row" className="period-row period-head">
          <div role="columnheader" className="period-dates">
            Flagged period
          </div>
          <div role="columnheader" className="period-port">
            Port
          </div>
          <div role="columnheader" className="period-peak">
            Peak
          </div>
          <div className="period-bar" aria-hidden="true">
            Peak against its own threshold
          </div>
          <div role="columnheader" className="period-threshold">
            Threshold
          </div>
          <div role="columnheader" className="period-event">
            Coincides with
          </div>
        </div>
      </div>
      {view.months.map((month) => (
        <div key={month.key} role="rowgroup">
          <div role="row">
            <div role="cell" aria-colspan={5} className="month-head">
              <h3>{monthName(month.key)}</h3>
              <p>{monthNote(month, month.count)}</p>
            </div>
          </div>
          {month.items.slice(0, month.count).map((a) => (
            <TableRow key={periodKey(a)} period={a} to={linkFor(a.key)} linkRef={view.linkRef} />
          ))}
          {month.hidden > 0 ? (
            <div role="row">
              <div role="cell" aria-colspan={5} className="month-more">
                <MonthButton view={view} month={month} />
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function PeriodBlocks({ view, linkFor }: MonthsProps): ReactNode {
  return view.months.map((month) => {
    const id = `month-${month.key}`;
    return (
      <div key={month.key} className="month">
        <div className="month-head">
          <h3 id={id}>{monthName(month.key)}</h3>
          <p>{monthNote(month, month.count)}</p>
        </div>
        <ol className="flagged-list" aria-labelledby={id}>
          {month.items.slice(0, month.count).map((a) => (
            <li key={periodKey(a)} data-period={periodKey(a)}>
              <FlaggedPeriod period={a} to={linkFor(a.key)} linkRef={view.linkRef} />
            </li>
          ))}
        </ol>
        {month.hidden > 0 ? <MonthButton view={view} month={month} /> : null}
      </div>
    );
  });
}

interface PeriodListProps extends MonthsProps {
  /** A port, a region or a date is chosen. */
  filtered: boolean;
  onePort: boolean;
}

/** The flagged periods month by month, and the button for older ones. */
export function PeriodList({ view, linkFor, filtered, onePort }: PeriodListProps) {
  const table = useMediaQuery(TABLE);
  const { count, total, more, loading } = view;
  const all = formatInteger(total);
  return (
    <>
      {table ? <PeriodTable view={view} linkFor={linkFor} /> : <PeriodBlocks view={view} linkFor={linkFor} />}
      {view.failure ? (
        <div className="period-foot">
          <ErrorState error={view.failure} title="Older periods could not be loaded" onRetry={() => void view.showMore()} />
        </div>
      ) : null}
      <div className="period-foot">
        {more ? (
          <button type="button" className="button" aria-disabled={loading || undefined} onClick={() => void view.showMore()}>
            {loading ? 'Loading older periods' : 'Show more'}
          </button>
        ) : null}
        <p>
          {count < total
            ? `${formatInteger(count)} of ${all} flagged periods shown.${more && !onePort ? ' Pick a port to reach older ones sooner.' : ''}`
            : total === 1
              ? 'The only flagged period is shown.'
              : `All ${all} ${filtered ? 'matching ' : ''}flagged periods are shown.`}
        </p>
      </div>
    </>
  );
}
