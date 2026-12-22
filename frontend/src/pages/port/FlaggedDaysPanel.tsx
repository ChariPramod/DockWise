import { Link } from 'react-router';
import { useAnomalies } from '../../api/queries';
import type { Anomaly } from '../../api/types';
import { FlaggedPeriod, hasThreshold, PeriodDates, periodNote } from '../../components/FlaggedPeriod';
import { Icon } from '../../components/Icon';
import { Num } from '../../components/Num';
import { EmptyState, ErrorState, Loading, Unavailable } from '../../components/States';
import { ThresholdBar } from '../../components/ThresholdBar';
import { sentence } from '../../lib/display';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';
import { PortSection } from './PortSection';

const SHOWN = 8;
const SHOWN_ON_PHONE = 4;
/** Where the five columns have room beside the heading, and where they have it under the heading. */
const TABLE = '(min-width: 1240px), (min-width: 900px) and (max-width: 1023px)';
const LEDE =
  'Days when more ships were waiting than on 95% of the 365 days before. A listed event at the same time is not proof of the cause.';

const periodKey = (period: Anomaly) => `${period.date}-${period.kind}`;

/** Laid out as boxes, as on the Alerts page, so the roles are written out. A row leads nowhere: the link below does. */
function PeriodTable({ periods, label }: { periods: readonly Anomaly[]; label: string }) {
  return (
    <div role="table" className="port-periods" aria-label={label}>
      <div role="rowgroup">
        <div role="row" className="port-period port-period-head">
          <div role="columnheader">Flagged period</div>
          <div role="columnheader" className="num-cell">
            Peak
          </div>
          <div role="presentation">Peak against its own threshold</div>
          <div role="columnheader" className="num-cell">
            Threshold
          </div>
          <div role="columnheader">Coincides with</div>
        </div>
      </div>
      <div role="rowgroup">
        {periods.map((period) => (
          <div role="row" className="port-period" key={periodKey(period)}>
            <div role="rowheader">
              <PeriodDates period={period} />
              <span className="port-period-note">{periodNote(period)}</span>
            </div>
            {hasThreshold(period) ? (
              <>
                <div role="cell" className="num-cell port-period-peak">
                  <Num waiting value={period.observed} missing="the peak is not recorded for this period" />
                </div>
                <ThresholdBar peak={period.observed} threshold={period.expected} />
                <div role="cell" className="num-cell">
                  <Num value={period.expected} missing="the threshold is not recorded for this period" />
                </div>
                <div role="cell" className={period.event ? 'port-period-event' : 'port-period-event muted'}>
                  {period.event ?? 'No listed event'}
                </div>
              </>
            ) : (
              // A kind without a threshold: its two figures are not a peak and a limit, so its sentence says it.
              <div role="cell" aria-colspan={3} className="port-period-event port-period-explained">
                {sentence(period.explanation)}
                {period.event ? ` Coincides with ${period.event}.` : ''}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The newest periods in which the queue of this port went over its own threshold. */
export function FlaggedDaysPanel({ slug, portName }: { slug: string; portName: string }) {
  const anomalies = useAnomalies({ port: slug, limit: SHOWN });
  const phone = useMediaQuery(PHONE);
  const table = useMediaQuery(TABLE);
  const { data } = anomalies;
  const label = `Flagged periods at ${portName}, newest first`;

  let body;
  if (!data) {
    body = anomalies.isPending ? (
      <Loading label="Loading the flagged periods" />
    ) : (
      <ErrorState error={anomalies.error} title="The flagged periods could not be loaded" onRetry={() => void anomalies.refetch()} />
    );
  } else if (!data.available) {
    body = <Unavailable title="Flagged periods are not published" reason="This snapshot has no flags. It does not mean that nothing was unusual." />;
  } else if (data.items.length === 0) {
    body = (
      <EmptyState title="No flagged periods for this port">
        <p>Nothing is flagged at this port in the published data. A queue is flagged only from 2 ships up.</p>
      </EmptyState>
    );
  } else {
    body = (
      <>
        {table ? (
          <PeriodTable periods={data.items} label={label} />
        ) : (
          <ol className="flagged-list port-period-list" aria-label={label}>
            {data.items.slice(0, phone ? SHOWN_ON_PHONE : SHOWN).map((period) => (
              <li key={periodKey(period)}>
                <FlaggedPeriod period={period} lead="dates" />
              </li>
            ))}
          </ol>
        )}
        <p className="port-periods-more">
          <Link to={`/alerts?port=${encodeURIComponent(slug)}`} className="arrow-link">
            All flagged periods for {portName}
            <Icon name="arrow-right" size={14} />
          </Link>
        </p>
      </>
    );
  }
  return (
    <PortSection title="Recent flagged periods" lede={LEDE}>
      {body}
    </PortSection>
  );
}
