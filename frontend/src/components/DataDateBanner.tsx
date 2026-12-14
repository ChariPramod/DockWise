import { useMeta } from '../api/queries';
import { describeError } from '../api/errors';
import { formatDaysOld } from '../lib/display';
import { DateText } from './Num';

/**
 * The data date, on every page. The archive is published quarterly, so the figures
 * describe a day months in the past; this bar says which one before anything else.
 */
export function DataDateBanner() {
  const meta = useMeta();

  if (meta.isPending) {
    return (
      <div className="data-banner" role="status">
        <div className="container data-banner-inner">
          <p className="data-banner-date">Data date: loading…</p>
        </div>
      </div>
    );
  }

  if (!meta.data) {
    const info = describeError(meta.error);
    return (
      <div className="data-banner data-banner-error" role="alert">
        <div className="container data-banner-inner">
          <p className="data-banner-date">Data date unknown</p>
          <p className="data-banner-note">
            {info.title}. {info.message}
          </p>
        </div>
      </div>
    );
  }

  const f = meta.data.freshness;
  return (
    <section className="data-banner" aria-label="Data date">
      <div className="container data-banner-inner">
        <p className="data-banner-date">
          Data date <DateText iso={f.data_through} weekday />
        </p>
        <p className="data-banner-age">{f.live ? 'Live AIS feed' : `Archive data, ${formatDaysOld(f.days_old) ?? 'age unknown'}`}</p>
        <p className="data-banner-note">{f.note}</p>
      </div>
    </section>
  );
}
