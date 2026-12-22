import type { ReactNode } from 'react';
import type { PortStatusResponse } from '../../api/types';
import { PercentileBar } from '../../components/charts/PercentileBar';
import { SectionHeading } from '../../components/Headings';
import { DateText, Figure, Num } from '../../components/Num';
import { formatCount, formatPercentChange, formatSigned, isMissing, MISSING_REASON } from '../../lib/display';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';
import { statusSentence, whyNoNormal } from './statusWords';

const NO_FIGURE = 'No figure for this port on the data date';
const NO_CHANGE = 'Needs sampled days in both weeks';

/** What a figure is, or why there is none. */
function noteOf(value: number | null, note: ReactNode, missing: string): ReactNode {
  return isMissing(value) ? missing : note;
}

/** The answer in short, on the seam between the head and the page: the queue on the data date, and how unusual it is. */
export function StatusPanel({ port }: { port: PortStatusResponse }) {
  const phone = useMediaQuery(PHONE);
  const { waiting, at_berth: berth, waiting_7d_avg: week, change_vs_prior_7d: change, vs_normal_pct: vsNormal, normal } = port;
  const mean = formatCount(normal.waiting_mean);
  const berthMean = formatCount(normal.at_berth_mean);
  const lastDays = formatCount(week);
  const days = port.recent_window_days ?? 7;
  return (
    <section className="slab port-figures" aria-label={`Figures on the data date for ${port.port}`}>
      <div className="port-count">
        <Figure
          kind="waiting"
          size="xl"
          label="Ships waiting"
          note={noteOf(waiting, <>Daily average, <DateText iso={port.date} /></>, NO_FIGURE)}
        >
          <Num waiting value={waiting} missing={MISSING_REASON.waiting} />
        </Figure>
      </div>
      <div className="port-past-year">
        <SectionHeading size="lead">Against its own past year</SectionHeading>
        <PercentileBar waiting={waiting} normal={normal} />
        {normal.waiting_p90 ? (
          <p className="port-levels" aria-hidden="true">
            Median {formatCount(normal.waiting_median)}, 75th {formatCount(normal.waiting_p75)}, 90th {formatCount(normal.waiting_p90)}
          </p>
        ) : null}
        <p>{statusSentence(port)}</p>
      </div>
      <ul className="port-cells">
        <Figure
          as="li"
          kind="berth"
          label="Ships at berth"
          note={noteOf(berth, berthMean === null ? 'Daily average' : `Daily average. Past year’s mean, ${berthMean}`, NO_FIGURE)}
        >
          <Num value={berth} missing={MISSING_REASON.waiting} />
        </Figure>
        <Figure
          as="li"
          label={phone ? `Change, ${days} days` : 'Change in ships waiting'}
          note={noteOf(
            change,
            `${phone ? `${days}-day mean` : `Last ${days} days, mean`} ${lastDays ?? 'not known'}, against the ${days} before`,
            NO_CHANGE,
          )}
        >
          <Num value={change} format={formatSigned} missing={MISSING_REASON.change} />
        </Figure>
        <Figure
          as="li"
          label="Against normal"
          note={noteOf(vsNormal, `${phone ? 'Past year’s mean' : 'Normal is the past year’s mean'}, ${mean ?? 'not known'}`, whyNoNormal(normal.waiting_mean))}
        >
          <Num value={vsNormal} format={formatPercentChange} missing={MISSING_REASON.vsNormal} />
        </Figure>
      </ul>
    </section>
  );
}
