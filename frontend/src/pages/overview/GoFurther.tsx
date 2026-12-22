import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { useAnomalies, useMeta, useValidation } from '../../api/queries';
import type { PortSummary } from '../../api/types';
import { Band } from '../../components/Band';
import { FlaggedPeriod, hasThreshold } from '../../components/FlaggedPeriod';
import { SectionHeading } from '../../components/Headings';
import { Icon } from '../../components/Icon';
import { formatCount, formatDate, formatInteger, isMissing } from '../../lib/display';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';
import { heldOut } from './ValidationSection';
import { sortPorts } from './sorting';

interface PictureProps {
  ports: readonly PortSummary[] | undefined;
}

/** The three longest queues, the longest as wide as the picture. */
function Bars({ ports = [] }: PictureProps) {
  const rows = sortPorts(ports, 'waiting', -1)
    .slice(0, 3)
    .flatMap(({ slug, port, waiting }) => (isMissing(waiting) ? [] : [{ slug, port, waiting }]));
  const most = rows[0]?.waiting || 1;
  return (
    <div className="further-bars">
      {rows.map(({ slug, port, waiting }) => (
        <div key={slug}>
          <span>{port}</span>
          <i>{formatCount(waiting)}</i>
          <span className="further-bar" style={{ '--part': `${(waiting / most) * 100}%` } as CSSProperties} />
        </div>
      ))}
    </div>
  );
}

/** The newest flagged period with a storm or a strike beside it, for what the Alerts page shows. */
function Flagged() {
  const { data } = useAnomalies({ limit: 50 });
  const period = data?.items.find((item) => item.event && hasThreshold(item)) ?? data?.items.find(hasThreshold);
  return period ? <FlaggedPeriod period={period} /> : null;
}

/** An example of a question and its answer, with the figures of the data date. */
function Talk({ ports = [], date }: PictureProps & { date: string | undefined }) {
  const [port] = sortPorts(ports, 'waiting', -1);
  const day = formatDate(date, { long: true });
  const now = formatCount(port?.waiting);
  const median = formatCount(port?.normal?.waiting_median);
  if (!port || !day || now === null || median === null) return null;
  return (
    <div className="further-talk">
      <p>Is {port.port} busier than usual?</p>
      <div>
        <b>D</b>
        <p>
          On {day} it had {now} ships waiting. The median day of the past year had {median}.
        </p>
      </div>
    </div>
  );
}

function Figures() {
  const { data: meta } = useMeta();
  const { data: validation } = useValidation();
  const checked = validation?.available ? heldOut(validation).length : 0;
  const figures = [
    { figure: formatInteger(meta?.days_built), label: 'days in the archive' },
    { figure: formatInteger(meta?.ports_monitored), label: 'monitored ports' },
    { figure: checked > 0 ? formatInteger(checked) : null, label: 'dates checked' },
  ];
  return (
    <div className="further-figures">
      {figures.map(({ figure, label }) =>
        figure === null ? null : (
          <p key={label}>
            <span>{figure}</span> {label}
          </p>
        ),
      )}
    </div>
  );
}

interface Page {
  to: string;
  title: string;
  /** Shorter on a phone, where there is no picture beside it. */
  line: string;
  short: string;
  picture: ReactNode;
}

/** The four other pages, each with a picture of what it shows. */
export function GoFurther({ ports, date }: PictureProps & { date: string | undefined }) {
  const phone = useMediaQuery(PHONE);
  const pages: Page[] = [
    {
      to: '/compare',
      title: 'Compare ports',
      line: 'Put up to four ports side by side over 90 days, a year or the whole archive.',
      short: 'Up to four ports side by side, over 90 days, a year or the whole archive.',
      picture: <Bars ports={ports} />,
    },
    {
      to: '/alerts',
      title: 'Check the alerts',
      line: 'Days when a queue passed the 95th percentile of the port’s own past year, with any listed event at the same time.',
      short: 'Days when a queue passed the 95th percentile of the port’s own past year.',
      picture: <Flagged />,
    },
    {
      to: '/advisor',
      title: 'Ask the advisor',
      line: 'Put a question in plain words. Each answer names its data date, and its numbers are checked against the data.',
      short: 'Put a question in plain words. Each answer names its data date.',
      picture: <Talk ports={ports} date={date} />,
    },
    {
      to: '/methods',
      title: 'Read the methods',
      line: 'The sources, the rules, the models and how well they scored are all on one page.',
      short: 'The sources, the rules, the models and how well they scored.',
      picture: <Figures />,
    },
  ];
  return (
    <Band as="section" space="section" line aria-labelledby="further-title">
      <div className="split split-ruled">
        <div className="split-side">
          <SectionHeading id="further-title" size="h2" lede="Four more pages use the same counts.">
            Go further than one day
          </SectionHeading>
        </div>
        <ul className="slab further">
          {pages.map(({ to, title, line, short, picture }) => (
            <li key={to}>
              {/* The pictures repeat figures of this page, so the words are enough to hear. */}
              {phone ? null : (
                <div className="further-picture" aria-hidden="true">
                  {picture}
                </div>
              )}
              <div className="further-words">
                <h3>
                  <Link className="stretched-link" to={to}>
                    {title}
                  </Link>
                </h3>
                <p>{phone ? short : line}</p>
              </div>
              {phone ? <Icon name="arrow-right" size={18} /> : null}
            </li>
          ))}
        </ul>
      </div>
    </Band>
  );
}
