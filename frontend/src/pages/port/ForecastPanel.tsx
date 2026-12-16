import { useForecast } from '../../api/queries';
import type { ForecastAvailable } from '../../api/types';
import { ForecastChart } from '../../components/charts/ForecastChart';
import { ValueView } from '../../components/KeyValue';
import { DateText, Num } from '../../components/Num';
import { Panel } from '../../components/Panel';
import { QueryView } from '../../components/QueryView';
import { EmptyState, Unavailable } from '../../components/States';
import { formatSigned } from '../../lib/display';

function ForecastTable({ forecast }: { forecast: ForecastAvailable }) {
  return (
    <div className="table-scroll" role="region" aria-label="Forecast table" tabIndex={0}>
      <table className="data-table compact">
        <caption>
          Ships waiting forecast from <DateText iso={forecast.origin} /> (daily mean). The 80% interval runs from p10 to p90.
        </caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col" className="num-cell">Days ahead</th>
            <th scope="col" className="num-cell">p10</th>
            <th scope="col" className="num-cell">Median (p50)</th>
            <th scope="col" className="num-cell">p90</th>
          </tr>
        </thead>
        <tbody>
          {forecast.horizons.map((h) => (
            <tr key={h.horizon_days}>
              <th scope="row">
                <DateText iso={h.date} />
              </th>
              <td className="num-cell">{h.horizon_days}</td>
              <td className="num-cell">
                <Num value={h.p10} />
              </td>
              <td className="num-cell">
                <Num value={h.p50} />
              </td>
              <td className="num-cell">
                <Num value={h.p90} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ForecastBody({ forecast, observed }: { forecast: ForecastAvailable; observed: number | null }) {
  const s = forecast.summary;
  if (forecast.horizons.length === 0) {
    return <EmptyState title="The forecast has no horizons">The API marked a forecast as published but sent no days.</EmptyState>;
  }
  return (
    <>
      {s ? (
        <p className="summary-line">
          {s.horizon_days} days after the data date the queue is expected to be <strong>{s.direction}</strong>: a median of{' '}
          <Num value={s.p50} /> ships waiting, <Num value={s.change_vs_today} format={formatSigned} /> against the data date.
        </p>
      ) : null}
      <ForecastChart forecast={forecast} observed={observed} />
      <ForecastTable forecast={forecast} />
      <p className="fine-print">
        Method by forecast day: {forecast.model}. Target: {forecast.target}. Forecasts start from the data date, not
        from today.
      </p>
      {forecast.accuracy && Object.keys(forecast.accuracy).length > 0 ? (
        <details className="table-disclosure">
          <summary>
            Backtest accuracy of the served method
            {forecast.size_group ? ` at ports with a ${forecast.size_group}` : ''}
          </summary>
          <ValueView value={forecast.accuracy} />
        </details>
      ) : null}
    </>
  );
}

export function ForecastPanel({ slug, observed }: { slug: string; observed: number | null }) {
  const forecast = useForecast(slug);
  return (
    <Panel title="Forecast: ships waiting, 1 to 14 days ahead" dataDate={forecast.data?.origin} dataDateLabel="Forecast from">
      <QueryView query={forecast} loadingLabel="Loading forecast">
        {(f) =>
          f.available ? (
            <ForecastBody forecast={f} observed={observed} />
          ) : (
            <Unavailable title="No forecast is published for this port" reason={f.reason}>
              <p className="state-hint">
                Once published, forecasts give a median and an 80% interval for each of the 14 days after the data date.
              </p>
            </Unavailable>
          )
        }
      </QueryView>
    </Panel>
  );
}
