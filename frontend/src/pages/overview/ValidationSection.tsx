import { lazy, Suspense } from 'react';
import { Link } from 'react-router';
import { useValidation } from '../../api/queries';
import type { ValidationResponse } from '../../api/types';
import { Band } from '../../components/Band';
import { SectionHeading } from '../../components/Headings';
import { Icon } from '../../components/Icon';
import { ErrorState, Loading, Unavailable } from '../../components/States';
import { formatInteger, formatNumber, formatProbability, isMissing, parseIsoDate } from '../../lib/display';
import { METHOD_SECTIONS } from '../../lib/site';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';

const ValidationChart = lazy(() => import('../../components/charts/ValidationChart').then((module) => ({ default: module.ValidationChart })));

const PORT = 'Savannah';
const MEASURE = 'waiting_container_mean';

interface Agreement {
  pearson: number;
  within_2: number;
  official_mean: number;
  ais_mean: number;
}

/** One row of `agreement`, which the API sends as loose records. Undefined unless all four figures are there. */
function agreementOf({ agreement = [] }: ValidationResponse, segment: string): Agreement | undefined {
  const row = agreement.find((entry) => entry.segment === segment && entry.measure === MEASURE);
  const figures = ['pearson', 'within_2', 'official_mean', 'ais_mean'] as const;
  return row && figures.every((key) => typeof row[key] === 'number') ? (row as unknown as Agreement) : undefined;
}

const MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const monthOf = (iso: string | undefined) => {
  const ms = parseIsoDate(iso);
  return ms === null ? '' : MONTH.format(ms);
};

/** The dates that set no counting rule: the fair test of our count. */
export const heldOut = (data: ValidationResponse) =>
  data.series.filter(
    (point) => point.port === PORT && point.segment === `${PORT}, held-out period` && !isMissing(point.bts_awaiting_berth) && !isMissing(point.waiting_container_mean),
  );

function Results({ data }: { data: ValidationResponse }) {
  const port = agreementOf(data, `${PORT} awaiting berth, held-out period`);
  const all = agreementOf(data, 'All U.S. ports awaiting berth, held-out period');
  const means = (row: Agreement) => `The official mean is ${formatNumber(row.official_mean)} ships and ours is ${formatNumber(row.ais_mean)}.`;
  const results = [
    ...(port
      ? [
          { label: `Correlation at ${PORT}`, figure: port.pearson.toFixed(2), note: '1 would mean the two counts always move together.' },
          { label: `Dates within 2 ships at ${PORT}`, figure: formatProbability(port.within_2), note: means(port) },
        ]
      : []),
    ...(all ? [{ label: 'Correlation for all US ports', figure: all.pearson.toFixed(2), note: `Same dates. ${means(all)}` }] : []),
  ];
  if (results.length === 0) return null;
  return (
    <ul className="match-results" aria-label="How well the two counts agree">
      {results.map(({ label, figure, note }) => (
        <li key={label}>
          <span className="match-label">{label}</span>
          <span className="match-figure">{figure}</span>
          <span className="match-note">{note}</span>
        </li>
      ))}
    </ul>
  );
}

function Comparison({ data, phone }: { data: ValidationResponse; phone: boolean }) {
  const points = heldOut(data);
  if (!data.available || points.length === 0) {
    return <Unavailable title="No comparison in this snapshot" reason="the official counts are not part of the published data" />;
  }
  const days = points.map((point) => point.date).sort();
  const dates = formatInteger(points.length);
  const span = `${monthOf(days[0])} to ${monthOf(days.at(-1))}`;
  return (
    <>
      <div className="match-chart">
        <Suspense fallback={<Loading label="Loading the comparison" />}>
          <ValidationChart
            port={PORT}
            points={points}
            period="held-out"
            note={`${phone ? '' : `Container ships waiting for ${PORT} on `}${dates} dates, ${span}. None of these dates set a counting rule.`}
          />
        </Suspense>
      </div>
      <Results data={data} />
    </>
  );
}

/** Our count of container ships against the official one, on dates that were not used to set the rules. */
export function ValidationSection() {
  const { data, error, isPending, refetch } = useValidation();
  const phone = useMediaQuery(PHONE);
  const more = (
    <Link className="arrow-link arrow-link-lg" to={`/methods#${METHOD_SECTIONS.validation}`}>
      How we checked
      <Icon name="arrow-right" size={18} />
    </Link>
  );
  return (
    <Band as="section" tone="dark" space="section" aria-labelledby="match-title">
      <div className="split split-ruled">
        <div className="split-side match-side">
          <SectionHeading
            id="match-title"
            size="h2"
            lede="The US Department of Transportation counts container ships waiting for a berth. We count the same ships our own way and compare."
          >
            Does it match the official count?
          </SectionHeading>
          {phone ? null : more}
        </div>
        <div className="split-main match-main" aria-busy={isPending || undefined}>
          {data ? (
            <Comparison data={data} phone={phone} />
          ) : error && !isPending ? (
            <ErrorState error={error} title="The comparison could not be loaded" onRetry={() => void refetch()} />
          ) : (
            <Loading className="match-wait" label="Loading the comparison" />
          )}
          <p className="match-limit">
            The official count leaves out tankers, bulk ships and car carriers, so that part of our queue has no outside check.
          </p>
          {phone ? more : null}
        </div>
      </div>
    </Band>
  );
}
