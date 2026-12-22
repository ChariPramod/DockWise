import { useMeta } from '../api/queries';
import { describeError } from '../api/errors';
import { formatDaysOld } from '../lib/display';
import { DataDate } from './Num';

/**
 * The data-date bar, under the header of every page. The archive is published quarterly,
 * so the figures describe a day months in the past; this bar says how old they are before
 * anything else. Where the header is wide enough to hold the date, the bar leaves it out.
 */
export function DataDateBanner() {
  const meta = useMeta();

  if (meta.isPending) {
    return (
      <div className="data-banner" data-band="dark" role="status">
        <div className="data-banner-inner">
          <p>Data date: loading…</p>
        </div>
      </div>
    );
  }

  if (!meta.data) {
    const info = describeError(meta.error);
    return (
      <div className="data-banner" data-band="dark" role="alert">
        <div className="data-banner-inner">
          <p>
            <strong>Data date unknown</strong>
          </p>
          <p className="data-banner-note">
            {info.title}. {info.message}
          </p>
        </div>
      </div>
    );
  }

  const f = meta.data.freshness;
  return (
    <section className="data-banner" data-band="dark" aria-label="Data date">
      <div className="data-banner-inner">
        <div className="data-banner-date">
          <DataDate date={f.data_through} />
        </div>
        <p>{f.live ? 'Live AIS feed' : `Archive data, ${formatDaysOld(f.days_old) ?? 'age unknown'}`}</p>
        <p className="data-banner-note">{f.note}</p>
      </div>
    </section>
  );
}
