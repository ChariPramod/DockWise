/* eslint-disable jsx-a11y-x/no-redundant-roles, jsx-a11y-x/no-interactive-element-to-noninteractive-role --
   The styles turn the rows into blocks on a phone, and a table without its display loses its roles. */
import { useValidation } from '../../api/queries';
import type { ValidationPoint, ValidationResponse } from '../../api/types';
import { ValidationChart } from '../../components/charts/ValidationChart';
import { SectionHeading } from '../../components/Headings';
import { DateText, Num } from '../../components/Num';
import { QueryView } from '../../components/QueryView';
import { NoFigure } from '../../components/Term';
import { Unavailable } from '../../components/States';
import { formatInteger, formatNumber, formatProbability, isMissing } from '../../lib/display';
import { METHOD_SECTIONS } from '../../lib/site';
import { comparisons, datesOf, isHeldOut, type Comparison, type SeriesKey } from './comparisons';
import { MethodSection } from './MethodSection';

const SAVANNAH = 'Savannah';
const LA_LB = 'Los Angeles-Long Beach';

function savannahNote(row: Comparison | undefined) {
  if (!row) return undefined;
  const [dates, official, ours, close] = [formatInteger(row.days), formatNumber(row.officialMean), formatNumber(row.ourMean), formatProbability(row.within2)];
  if (dates === null || official === null || ours === null || close === null) return undefined;
  return `${dates} dates that we did not use to set our counting rules. The official mean is ${official} ships and ours is ${ours}. The two are within 2 ships on ${close} of the dates.`;
}

/** Only with its figures: without them the text would say nothing that can be checked. */
function WhereItFallsShort({ offshore, nearShore }: { offshore?: Comparison; nearShore?: Comparison }) {
  if (!offshore) return null;
  const [dates, official, ours] = [formatInteger(offshore.days), formatNumber(offshore.officialMean), formatNumber(offshore.ourMean)];
  if (dates === null || official === null || ours === null) return null;
  const short = nearShore && !isMissing(nearShore.bias) && nearShore.bias < 0 ? formatNumber(-nearShore.bias) : null;
  return (
    <div className="validation-short">
      <SectionHeading level={3} size="lead">
        Where our count falls short
      </SectionHeading>
      <p>
        From November 16, 2021 the queue for Los Angeles-Long Beach was held far offshore, beyond the shore receivers. On {dates} dates in that period the
        official mean is {official} ships and ours is {ours}.
        {short ? ` Before that, with the queue near shore, we were still ${short} ships short on average.` : ''}
      </p>
    </div>
  );
}

/** As the model card and the overview round it: 0.945 is 0.94 in both. */
const formatCorrelation = (value: number | null | undefined) => (isMissing(value) ? null : value.toFixed(2));

const COLUMNS: { name: string; value: (row: Comparison) => number | null; format: (value: number | null | undefined) => string | null; ours?: boolean }[] = [
  { name: 'Dates', value: (row) => row.days, format: formatInteger },
  { name: 'Official mean', value: (row) => row.officialMean, format: formatNumber },
  { name: 'Our mean', value: (row) => row.ourMean, format: formatNumber, ours: true },
  { name: 'Average gap', value: (row) => row.meanGap, format: formatNumber },
  { name: 'Within 2 ships', value: (row) => row.within2, format: formatProbability },
  { name: 'Correlation', value: (row) => row.correlation, format: formatCorrelation },
];

const WORDS = ['', 'first', 'first two', 'first three'];
const LAST_WORDS = ['', 'last', 'last two', 'last three'];
const rowsCover = (count: number) => (count === 1 ? 'row covers' : 'rows cover');

function Dates({ of }: { of: [string, string] }) {
  return (
    <>
      <DateText long iso={of[0]} /> to <DateText long iso={of[1]} />
    </>
  );
}

/** What the figures are and which dates they cover. The dates are those of the series behind the charts. */
function ComparisonsNote({ rows, series }: { rows: readonly Comparison[]; series: readonly ValidationPoint[] }) {
  const later = rows.filter((row) => row.heldOut).length;
  const laterDates = datesOf(series.filter(isHeldOut));
  const earlierDates = datesOf(series.filter((point) => !isHeldOut(point)));
  const earlier = rows.length - later;
  return (
    <p className="comparisons-note">
      <span className="comparisons-what">Container ships waiting. LA-LB is Los Angeles-Long Beach. </span>
      {later && laterDates ? (
        <>
          The {WORDS[later]} {rowsCover(later)} dates from <Dates of={laterDates} />, which were not used to set our counting rules.{' '}
        </>
      ) : null}
      {earlier && earlierDates ? (
        <>
          The {LAST_WORDS[earlier]} {earlier === 1 ? 'covers' : 'cover'} <Dates of={earlierDates} />.{' '}
        </>
      ) : null}
      The Los Angeles-Long Beach queue moved offshore on November 16, 2021.
    </p>
  );
}

function AllComparisons({ rows, series }: { rows: readonly Comparison[]; series: readonly ValidationPoint[] }) {
  return (
    <div className="all-comparisons">
      <SectionHeading id="all-comparisons" level={3} size="lead">
        All comparisons
      </SectionHeading>
      <p className="comparisons-intro">Container ships waiting. LA-LB is Los Angeles-Long Beach.</p>
      <table role="table" className="comparisons" aria-labelledby="all-comparisons">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              Series
            </th>
            {COLUMNS.map(({ name }) => (
              <th role="columnheader" scope="col" key={name}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr role="row" key={row.key}>
              <th role="rowheader" scope="row">
                {row.name}
              </th>
              {COLUMNS.map(({ name, value, format, ours }) => (
                <td role="cell" key={name}>
                  <span className="method-cell-label" aria-hidden="true">
                    {name}
                  </span>
                  {isMissing(value(row)) ? <NoFigure text="The comparison in this snapshot does not have this figure." /> : <Num value={value(row)} format={format} waiting={ours} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ComparisonsNote rows={rows} series={series} />
    </div>
  );
}

function Results({ data }: { data: ValidationResponse }) {
  const rows = comparisons(data);
  const row = (key: SeriesKey) => rows.find((entry) => entry.key === key);
  const pointsOf = (port: string) => data.series.filter((point) => point.port === port);
  const laLb = pointsOf(LA_LB);
  const compared = laLb.filter((point) => !isMissing(point.bts_awaiting_berth) && !isMissing(point.waiting_container_mean)).length;
  return (
    <div className="validation-results">
      <ValidationChart port={SAVANNAH} points={pointsOf(SAVANNAH)} period="held-out" note={savannahNote(row('savannah'))} />
      <WhereItFallsShort offshore={row('offshore')} nearShore={row('nearShore')} />
      <ValidationChart
        port={LA_LB}
        points={laLb}
        note={`${formatInteger(compared)} dates. From November 2021 the queue was held far offshore, beyond the shore receivers, so our count falls well short there.`}
      />
      {rows.length ? <AllComparisons rows={rows} series={data.series} /> : <p className="muted">The statistics of the comparison are not in this snapshot.</p>}
    </div>
  );
}

export function Validation() {
  const validation = useValidation();
  return (
    <MethodSection
      id={METHOD_SECTIONS.validation}
      busy={validation.isPending}
      lede="The US Department of Transportation publishes how many container ships wait for a berth. We compare our count of container ships with it, date by date."
    >
      <div className="validation-body">
        <QueryView query={validation} loadingLabel="Loading the validation" errorTitle="The validation could not be loaded">
          {(data) =>
            data.available && data.series.length ? (
              <Results data={data} />
            ) : (
              <Unavailable title="No comparison in this snapshot" reason="the official counts are not part of the published data" />
            )
          }
        </QueryView>
      </div>
    </MethodSection>
  );
}
