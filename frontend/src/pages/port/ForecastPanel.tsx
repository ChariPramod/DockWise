import { isRecord } from '../../api/client';
import { useForecast } from '../../api/queries';
import type { ForecastAvailable, ForecastSummary, HorizonAccuracy } from '../../api/types';
import { ChartFrame, ChartLoading } from '../../components/charts/ChartFrame';
import { DataTableDisclosure } from '../../components/charts/common';
import { ForecastChart } from '../../components/charts/ForecastChart';
import { DateText, Missing, Num } from '../../components/Num';
import { ErrorState, Unavailable } from '../../components/States';
import { formatCount, formatInteger, formatNumber, formatProbability, formatSkill, isMissing } from '../../lib/display';
import { plainReason } from '../../lib/reasons';
import { PortSection } from './PortSection';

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

const DAYS_IN_WORDS: Record<number, string> = { 1: 'One day', 7: 'Seven days', 14: 'Fourteen days' };

/** What the forecast says, in the words the API chose for its direction. */
function ForecastLede({ summary }: { summary: ForecastSummary }) {
  const { horizon_days: days, direction, p50, change_vs_today: change, waiting_on_origin: before } = summary;
  const flat = direction === 'about flat';
  return (
    <>
      {DAYS_IN_WORDS[days] ?? `${days} days`} after the data date the queue is expected to be {direction}: a median of <Num value={p50} /> ships
      waiting
      {flat && !isMissing(before) ? <>, against {formatCount(before)} on the data date</> : null}
      {!flat && !isMissing(change) ? (
        <>
          , {formatCount(Math.abs(change))} {change < 0 ? 'fewer' : 'more'} than on the data date
        </>
      ) : null}
      .
    </>
  );
}

const LEDE = 'Ships waiting on each of the 14 days after the data date.';

function Accuracy({ forecast }: { forecast: ForecastAvailable }) {
  const accuracy = accuracyByHorizon(forecast);
  return (
    <>
      {accuracy.length > 0 ? (
        <DataTableDisclosure
          summary={`Backtest accuracy of the served method${
            forecast.size_group ? ` at ports with a ${forecast.size_group}` : ''
          }, scored on its later part`}
        >
          <AccuracyTable forecast={forecast} accuracy={accuracy} />
        </DataTableDisclosure>
      ) : null}
      <p className="fine-print">
        Method by forecast day: {forecast.model}. Target: {forecast.target}. Forecasts start from the data date.
      </p>
    </>
  );
}

interface ForecastPanelProps {
  slug: string;
  /** Ships waiting on the data date, for the first point of the chart. */
  observed: number | null;
  /** For the title of the chart until the forecast itself has arrived. */
  portName?: string;
}

/** Ships waiting on the days after the data date: the median, and the interval around it. */
export function ForecastPanel({ slug, observed, portName }: ForecastPanelProps) {
  const forecast = useForecast(slug);
  const { data } = forecast;

  if (data?.available && data.horizons.length > 0) {
    return (
      <PortSection title="Forecast" lede={data.summary ? <ForecastLede summary={data.summary} /> : LEDE}>
        <ForecastChart forecast={data} observed={observed} />
        <Accuracy forecast={data} />
      </PortSection>
    );
  }
  if (data) {
    return (
      <PortSection title="Forecast" lede={LEDE}>
        <Unavailable
          title="No forecast for this port"
          reason={data.available ? 'A forecast was published for this port, but without any days' : plainReason(data.reason)}
        />
      </PortSection>
    );
  }
  return (
    <PortSection title="Forecast" lede={LEDE}>
      <ChartFrame title={portName ? `${portName}, 14-day forecast` : '14-day forecast'}>
        {forecast.isPending ? (
          <ChartLoading label="Loading the forecast" />
        ) : (
          <ErrorState error={forecast.error} title="The forecast could not be loaded" onRetry={() => void forecast.refetch()} />
        )}
      </ChartFrame>
    </PortSection>
  );
}
