import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useMeta } from '../api/queries';
import { PAGES } from '../lib/site';
import { FindPort } from './FindPort';
import { Icon } from './Icon';
import { DateText } from './Num';
import { Wordmark } from './Wordmark';

type Drawer = 'menu' | 'search';

/**
 * Wide: name, navigation, data date, port search. Narrow: a button each opens the
 * navigation and the search, and the head of the page has the date (<PageDate>).
 */
export function SiteHeader() {
  const meta = useMeta();
  const { key } = useLocation();
  // Remembering the page it was opened on closes it as soon as another one is visited.
  const [opened, setOpened] = useState<{ drawer: Drawer; on: string } | null>(null);
  const open = opened?.on === key ? opened.drawer : null;
  const buttons = useRef<Partial<Record<Drawer, HTMLButtonElement | null>>>({});
  const header = useRef<HTMLElement>(null);
  const ids: Record<Drawer, string> = { menu: useId(), search: useId() };

  useEffect(() => {
    if (!open) return;
    if (open === 'search') header.current?.querySelector('input')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpened(null);
      buttons.current[open]?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const toggle = (drawer: Drawer, label: string) => (
    <button
      type="button"
      className="icon-button"
      ref={(el) => {
        buttons.current[drawer] = el;
      }}
      aria-expanded={open === drawer}
      aria-controls={ids[drawer]}
      onClick={() => setOpened(open === drawer ? null : { drawer, on: key })}
    >
      <Icon name={open === drawer ? 'close' : drawer} size={20} />
      <span className="visually-hidden">{label}</span>
    </button>
  );

  return (
    <header ref={header} className="site-header" data-band="dark" data-open={open ?? undefined}>
      <Link to="/" className="brand" aria-label="DockWise home">
        <Wordmark />
      </Link>
      <div className="header-tools">
        {toggle('search', 'Find a port')}
        {toggle('menu', 'Menu')}
      </div>
      <nav id={ids.menu} className="site-nav" aria-label="Main">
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
      <FindPort id={ids.search} />
    </header>
  );
}
