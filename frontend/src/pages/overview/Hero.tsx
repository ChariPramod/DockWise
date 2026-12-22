import { lazy, Suspense } from 'react';
import { Link } from 'react-router';
import { useMeta, usePortVessels } from '../../api/queries';
import { Band } from '../../components/Band';
import { DepthDrawing } from '../../components/DepthDrawing';
import { Icon } from '../../components/Icon';
import { DateText } from '../../components/Num';
import { ErrorState, Loading } from '../../components/States';
import { formatDaysAgo } from '../../lib/display';
import { cx } from '../../lib/misc';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { HeroKey } from './HeroKey';

// Leaflet is large, and the title does not wait for it.
const HeroMap = lazy(() => import('./HeroMap').then((module) => ({ default: module.HeroMap })));

/** Room for the text and the map beside each other. As in overview.css. */
const BESIDE = '(min-width: 1200px)';
/** Soundings that would run into the text or the key, with the map beside the text and without. */
const UNDER_TEXT = ['44,415', '279,365', '728,629', '482,700', '1314,653'];
const UNDER_WIDE_TEXT = [...UNDER_TEXT, '180,158', '433,103'];

/** The one place on this page that says how old the figures are. */
function DispatchLine() {
  const meta = useMeta();
  const { data } = meta;
  if (!data && !meta.isPending) {
    return (
      <p className="dispatch" role="alert">
        Data date unknown
      </p>
    );
  }
  const age = data && !data.freshness.live ? formatDaysAgo(data.freshness.days_old) : null;
  return (
    <p className="dispatch" role={data ? undefined : 'status'}>
      <span className="dispatch-label">Data date</span>{' '}
      {data ? (
        <span>
          <DateText iso={data.freshness.data_through} long />
          <span className="dispatch-more">, the latest day in the archive</span>
          {age ? `, ${age}` : null}
        </span>
      ) : (
        <span>Loading…</span>
      )}
    </p>
  );
}

/** Ships off the port with the longest queue. Always Houston: the places of the names are set by hand. */
function Waters({ beside }: { beside: boolean }) {
  const query = usePortVessels('houston');
  const { data } = query;
  if (!data && !query.isPending) {
    return (
      <div className="hero-figure">
        <div className="hero-map is-empty">
          <ErrorState error={query.error} title="The ships waiting for Houston could not be loaded." onRetry={() => void query.refetch()} />
        </div>
      </div>
    );
  }
  const waiting = (
    <>
      <div className="hero-map is-empty">
        <Loading label="Loading the ships waiting for Houston" />
      </div>
      <HeroKey counts={null} beside={beside} berths={beside} />
    </>
  );
  return (
    <div className="hero-figure" aria-busy={!data}>
      {data ? (
        <Suspense fallback={waiting}>
          <HeroMap vessels={data.items} hour={data.as_of_hour} beside={beside} />
        </Suspense>
      ) : (
        waiting
      )}
    </div>
  );
}

interface HeroProps {
  /** Nothing but the title and its lead, for a page without any figure. */
  plain?: boolean;
  /** Whether the page has the map that the first button leads to. */
  map?: boolean;
}

/** The top of the page: what is counted, from which day, and the ships of one port as they lay. */
export function Hero({ plain = false, map = true }: HeroProps) {
  const ports = useMeta().data?.ports_monitored;
  const beside = useMediaQuery(BESIDE);
  return (
    <Band as="header" tone="dark" space="none" className={cx('hero', plain && 'hero-plain')}>
      <DepthDrawing scale={1.111} without={beside && !plain ? UNDER_TEXT : UNDER_WIDE_TEXT} />
      <div className="hero-text">
        <h1 className="ticked">Ships waiting at US ports</h1>
        <p className="hero-lead">
          Cargo ships and tankers at anchor, waiting for a berth.{' '}
          <span>Counted at {ports ? `${ports} monitored ports` : 'the monitored ports'}, and compared with each port’s own past year.</span>
        </p>
        {plain ? (
          <p className="hero-unknown">Data date unknown</p>
        ) : (
          <>
            <p className="hero-actions">
              {map ? (
                <a className="button button-lg" href="#map">
                  See the map
                  <Icon name="arrow-right" />
                </a>
              ) : null}
              <Link className="button button-outline button-lg" to="/compare">
                Compare ports
              </Link>
            </p>
            <DispatchLine />
          </>
        )}
      </div>
      {plain ? null : <Waters beside={beside} />}
    </Band>
  );
}
