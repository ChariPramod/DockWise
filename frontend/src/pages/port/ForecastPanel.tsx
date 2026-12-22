import { isRecord } from '../../api/client';
import { useForecast } from '../../api/queries';
import type { ForecastAvailable, HorizonAccuracy } from '../../api/types';
import { DataTableDisclosure } from '../../components/charts/common';
import { ForecastChart } from '../../components/charts/ForecastChart';
import { DateText, Missing, Num } from '../../components/Num';
import { Panel } from '../../components/Panel';
import { QueryView } from '../../components/QueryView';
import { EmptyState, Unavailable } from '../../components/States';
import { formatInteger, formatNumber, formatProbability, formatSigned, formatSkill, intervalName } from '../../lib/display';

function ForecastTable({ forecast }: { forecast: ForecastAvailable }) {
  const { interval } = forecast;
  return (
    <div className="table-scroll" role="region" aria-label="Forecast table" tabIndex={0}>
      <table className="data-table compact">
        <caption>
          Ships waiting forecast from <DateText iso={forecast.origin} /> (daily mean). The {intervalName(interval)} runs from{' '}
          {interval.lower} to {interval.upper}.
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

/** "2026-03-31 to 2026-09-29" as two dates; anything else as sent. */
function ScoredOn({ text }: { text: string }) {
  const m = /^(\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})$/.exec(text.trim());
  if (!m) return <>{text}</>;
  return (
    <>
      <DateText iso={m[1]} /> to <DateText iso={m[2]} />
    </>
  );
}

function Method({ name }: { name: string | undefined }) {
  return typeof name === 'string' && name ? <code>{name}</code> : <Missing />;
}

/** The served method's backtest by horizon: its MAE, its skill against AR(1) and its interval's coverage. */
function AccuracyTable({ forecast, accuracy }: { forecast: ForecastAvailable; accuracy: [number, HorizonAccuracy][] }) {
  const periods = [...new Set(accuracy.map(([, a]) => a.scored_on))];
  const onePeriod = periods.length === 1 && typeof periods[0] === 'string' ? periods[0] : null;
  return (
    <div className="table-scroll" role="region" aria-label="Backtest accuracy" tabIndex={0}>
      <table className="data-table compact">
        <caption>
          Scored on the later part of the backtest
          {onePeriod ? (
            <>
              , <ScoredOn text={onePeriod} />
            </>
          ) : null}
          . The method was chosen on the whole backtest, which includes that part, so expect slightly larger errors on
          new data. In the method columns, model is the forecasting model and any other name a baseline. MAE is the mean
          absolute error of the median, in ships. Skill is the share of AR(1)&apos;s error the method removes (0
          matches AR(1), below 0 is worse). Coverage is the share of outcomes inside the interval, against{' '}
          {formatNumber(forecast.interval.coverage_pct, 0)}% intended.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="num-cell">Days ahead</th>
            <th scope="col">Median from</th>
            <th scope="col">Interval from</th>
            <th scope="col" className="num-cell">MAE</th>
            <th scope="col" className="num-cell">Skill vs AR(1)</th>
            <th scope="col" className="num-cell">Interval coverage</th>
            <th scope="col" className="num-cell">Forecasts scored</th>
            {onePeriod ? null : <th scope="col">Scored on</th>}
          </tr>
        </thead>
        <tbody>
          {accuracy.map(([horizon, a]) => (
            <tr key={horizon}>
              <th scope="row" className="num-cell">
                {horizon}
              </th>
              <td>
                <Method name={a.median} />
              </td>
              <td>
                <Method name={a.interval} />
              </td>
              <td className="num-cell">
                <Num value={a.mae} format={(v) => formatNumber(v, 2)} />
              </td>
              <td className="num-cell">
                <Num value={a.skill_vs_ar1} format={formatSkill} />
              </td>
              <td className="num-cell">
                <Num value={a.coverage} format={formatProbability} />
              </td>
              <td className="num-cell">
                <Num value={a.n} format={formatInteger} />
              </td>
              {onePeriod ? null : <td>{typeof a.scored_on === 'string' ? <ScoredOn text={a.scored_on} /> : <Missing />}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Accuracy entries keyed by horizon ("1" to "14"), in horizon order. */
function accuracyByHorizon(forecast: ForecastAvailable): [number, HorizonAccuracy][] {
  return Object.entries(forecast.accuracy ?? {})
    .filter((entry): entry is [string, HorizonAccuracy] => /^\d+$/.test(entry[0]) && isRecord(entry[1]))
    .map(([h, a]): [number, HorizonAccuracy] => [Number(h), a])
    .sort((a, b) => a[0] - b[0]);
}

function ForecastBody({ forecast, observed }: { forecast: ForecastAvailable; observed: number | null }) {
  const s = forecast.summary;
  const accuracy = accuracyByHorizon(forecast);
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
      {accuracy.length > 0 ? (
        <DataTableDisclosure
          summary={`Backtest accuracy of the served method${
            forecast.size_group ? ` at ports with a ${forecast.size_group}` : ''
          }, scored on its later part`}
        >
          <AccuracyTable forecast={forecast} accuracy={accuracy} />
        </DataTableDisclosure>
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
                Once published, forecasts give a median and an interval for each of the 14 days after the data date.
              </p>
            </Unavailable>
          )
        }
      </QueryView>
    </Panel>
  );
}
