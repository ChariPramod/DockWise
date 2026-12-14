import { Suspense, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useMeta } from '../api/queries';
import { DataDateBanner } from './DataDateBanner';
import { ErrorBoundary } from './ErrorBoundary';
import { Loading } from './States';

const NAV = [
  { to: '/', label: 'Overview', end: true },
  { to: '/compare', label: 'Compare', end: false },
  { to: '/alerts', label: 'Alerts', end: false },
  { to: '/advisor', label: 'Advisor', end: false },
  { to: '/methods', label: 'Methods', end: false },
];

/** Move focus to the main region after client-side navigation, as a page load would. */
function useFocusOnNavigate() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.getElementById('main')?.focus({ preventScroll: false });
  }, [pathname]);
}

function SiteFooter() {
  const meta = useMeta();
  const sources = meta.data?.sources;
  return (
    <footer className="site-footer">
      <div className="container">
        <p>
          DockWise measures cargo ships and tankers waiting for a berth from public data. Figures describe the data date shown at
          the top of each page, not today.
        </p>
        {sources ? (
          <ul className="source-list" aria-label="Data sources">
            {Object.entries(sources).map(([key, text]) => (
              <li key={key}>{text}</li>
            ))}
          </ul>
        ) : null}
        <p>
          <Link to="/methods">How the figures are made and checked</Link>
        </p>
      </div>
    </footer>
  );
}

export function Layout() {
  const location = useLocation();
  useFocusOnNavigate();
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand" aria-label="DockWise home">
            <span className="brand-mark" aria-hidden="true" />
            <span className="brand-name">DockWise</span>
            <span className="brand-tag">US port queues</span>
          </Link>
          <nav aria-label="Main">
            <ul className="nav-list">
              {NAV.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <DataDateBanner />
      <main id="main" className="container main" tabIndex={-1}>
        <ErrorBoundary label="This page" resetKey={location.pathname}>
          <Suspense fallback={<Loading label="Loading page" />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <SiteFooter />
    </>
  );
}
