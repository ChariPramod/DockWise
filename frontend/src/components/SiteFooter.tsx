import { Link, useLocation } from 'react-router';
import { useMeta } from '../api/queries';
import { METHOD_SECTIONS, PAGES, SOURCES } from '../lib/site';
import { DateText } from './Num';
import { Wordmark } from './Wordmark';

const METHODS = [
  { to: `/methods#${METHOD_SECTIONS.waiting}`, label: 'When a ship is waiting' },
  { to: `/methods#${METHOD_SECTIONS.validation}`, label: 'Validation' },
  { to: `/methods#${METHOD_SECTIONS.models}`, label: 'Models and their limits' },
  { to: `/methods#${METHOD_SECTIONS.limitations}`, label: 'Known limitations' },
];

/** Dark under the overview, which closes on a light band; follows the page elsewhere. */
export function SiteFooter() {
  const meta = useMeta();
  const { pathname } = useLocation();
  return (
    <footer className="site-footer band-rails" data-band={pathname === '/' ? 'dark' : undefined}>
      <div className="footer-brand">
        <Wordmark size="lg" />
        <div className="footer-date">
          <p className={meta.data ? 'footer-through' : undefined}>
            <strong>
              {meta.data ? (
                <>
                  Data through <DateText iso={meta.data.freshness.data_through} long />
                </>
              ) : meta.isPending ? (
                'Loading the data date'
              ) : (
                'Data date unknown'
              )}
            </strong>
          </p>
          <p>NOAA publishes the archive quarterly</p>
        </div>
      </div>
      <div className="footer-columns">
        <div>
          <h2 className="footer-title">Pages</h2>
          <ul className="footer-list">
            {PAGES.map((page) => (
              <li key={page.to}>
                <Link to={page.to}>{page.label}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="footer-title">Sources</h2>
          <ul className="footer-list">
            {SOURCES.map((source) => (
              <li key={source.label}>{source.href ? <a href={source.href}>{source.label}</a> : source.label}</li>
            ))}
          </ul>
        </div>
        <div className="footer-methods">
          <h2 className="footer-title">Methods</h2>
          <ul className="footer-list">
            {METHODS.map((link) => (
              <li key={link.to}>
                <Link to={link.to}>{link.label}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
