import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useMeta } from '../api/queries';
import { PAGES } from '../lib/site';
import { useMediaQuery } from '../lib/useMediaQuery';
import { FindPort } from './FindPort';
import { Icon } from './Icon';
import { DateText } from './Num';
import { Wordmark } from './Wordmark';

/** Under this width the navigation opens from a button. */
const COMPACT = '(max-width: 959px)';

/**
 * Wide: name, navigation, data date, port search. Narrow: a button opens the navigation, the
 * search stands before it, and the head of the page has the date (<PageDate>).
 */
export function SiteHeader() {
  const meta = useMeta();
  const { key } = useLocation();
  // Remembering the page it was opened on closes it as soon as another one is visited.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === key;
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const compact = useMediaQuery(COMPACT);
  // One element for two places: the key keeps what was typed when the window changes.
  const search = <FindPort key="search" onOpen={() => setOpenedOn(null)} />;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenedOn(null);
      button.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <header className="site-header" data-band="dark" data-open={open ? 'menu' : undefined}>
      <Link to="/" className="brand" aria-label="DockWise home">
        <Wordmark />
      </Link>
      {compact ? search : null}
      <div className="header-tools">
        <button
          type="button"
          className="icon-button"
          ref={button}
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpenedOn(open ? null : key)}
        >
          <Icon name={open ? 'close' : 'menu'} size={20} />
          <span className="visually-hidden">Menu</span>
        </button>
      </div>
      <nav id={menuId} className="site-nav" aria-label="Main">
        <ul className="nav-list">
          {PAGES.map((page) => (
            <li key={page.to}>
              <NavLink to={page.to} end={page.to === '/'}>
                {page.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <p className="header-date">
        {meta.data ? (
          <>
            Data date <DateText iso={meta.data.freshness.data_through} />
          </>
        ) : meta.isPending ? (
          'Loading the data date'
        ) : (
          'Data date unknown'
        )}
      </p>
      {compact ? null : search}
    </header>
  );
}
