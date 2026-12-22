import { useMeta } from '../api/queries';
import { DataDate } from './Num';

/**
 * The data date in the head of a page, with the age of the archive beside it. The archive is
 * published quarterly, so the figures describe a day months in the past. Every page says so
 * once, here; panels, tables and charts give their date without the age.
 */
export function PageDate() {
  const meta = useMeta();
  if (meta.data) {
    const { data_through, days_old, live } = meta.data.freshness;
    return <DataDate date={data_through} daysOld={live ? null : days_old} />;
  }
  if (meta.isPending) {
    return (
      <p className="data-date" role="status">
        <span className="data-date-label">Data date</span> <span className="data-date-age">Loading…</span>
      </p>
    );
  }
  return (
    <p className="data-date" role="alert">
      Data date unknown
    </p>
  );
}
