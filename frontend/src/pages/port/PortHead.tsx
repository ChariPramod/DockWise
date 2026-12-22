import { Link } from 'react-router';
import type { PortStatusResponse, PortSummary } from '../../api/types';
import { DepthDrawing } from '../../components/DepthDrawing';
import { PageHead } from '../../components/Headings';
import { Icon } from '../../components/Icon';
import { PageDate } from '../../components/PageDate';
import { StatusBadge } from '../../components/StatusBadge';
import { PHONE, useMediaQuery } from '../../lib/useMediaQuery';

/** What the list of ports already says about a port, before its own figures arrive. */
export type KnownPort = Pick<PortSummary, 'port' | 'region' | 'locode'>;

interface PortHeadProps {
  /** Name, region and code, as far as they are known. */
  known: KnownPort | undefined;
  /** The answer for this port. Without it the head has no status. */
  port?: PortStatusResponse;
  /** The page leads on to Compare, but not when there is nothing to compare. */
  compare?: string;
}

/** Soundings of the drawing that the name of the port would stand on. */
const UNDER_NAME = ['180,158'];
const UNDER_LONG_NAME = ['180,158', '433,103'];

function Trail({ name, region }: { name: string; region: string }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="breadcrumb">
        <li>
          <Link to="/">Overview</Link>
        </li>
        <li>
          <Link to={`/?region=${encodeURIComponent(region)}`}>{region}</Link>
        </li>
        <li aria-current="page">{name}</li>
      </ol>
    </nav>
  );
}

/** The dark band with the name of a port, its status, and what is known about it. */
export function PortHead({ known, port, compare }: PortHeadProps) {
  const phone = useMediaQuery(PHONE);
  const back = (
    <Link to="/" className="back-link">
      <Icon name="arrow-left" />
      Overview
    </Link>
  );
  return (
    <PageHead
      size="lg"
      title={known?.port ?? 'Port'}
      eyebrow={phone || !known ? back : <Trail name={known.port} region={known.region} />}
      backdrop={phone ? null : <DepthDrawing scale={1.4} without={known && known.port.length > 8 ? UNDER_LONG_NAME : UNDER_NAME} />}
      aside={
        compare ? (
          <Link to={`/compare?ports=${encodeURIComponent(compare)}`} className="button button-outline button-lg">
            Compare with other ports
          </Link>
        ) : null
      }
    >
      <div className="port-facts">
        {port ? <StatusBadge status={port.status} monitored={port.monitored} size={phone ? 'md' : 'lg'} /> : null}
        {known ? <span>{known.region}</span> : null}
        {known?.locode ? <span className="mono port-code">{known.locode}</span> : null}
        <PageDate />
      </div>
      {port?.note ? <p className="port-note">{port.note}</p> : null}
      {port?.quirk ? <p className="port-note">About its record: {port.quirk}.</p> : null}
    </PageHead>
  );
}
