import { useCallback, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '../../components/Icon';
import { useDismiss } from '../../lib/useDismiss';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { SECTIONS, useCurrentSection } from './sections';

/** One column: the list has no room beside the sections. */
const ONE_COLUMN = '(max-width: 1023px)';

function SectionLinks({ current, onPick }: { current: string; onPick?: () => void }) {
  return SECTIONS.map(({ id, name }) => (
    <li key={id}>
      <Link to={`#${id}`} aria-current={id === current ? 'true' : undefined} onClick={onPick}>
        {name}
      </Link>
    </li>
  ));
}

/** One row that stays at the top of the window and says where the reader is. It opens the list. */
function SectionMenu({ current }: { current: string }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const box = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = useCallback((by: 'escape' | 'press') => {
    setOpen(false);
    if (by === 'escape') toggle.current?.focus();
  }, []);
  useDismiss(open, box, close);
  return (
    <nav className="on-this-page on-this-page-row" aria-label="On this page" ref={box}>
      <button ref={toggle} type="button" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen(!open)}>
        <span className="on-this-page-label">On this page</span>
        <span className="on-this-page-current">{SECTIONS.find(({ id }) => id === current)?.name}</span>
        <Icon name="chevron-down" size={16} />
      </button>
      <ul id={menuId} hidden={!open}>
        <SectionLinks current={current} onPick={() => setOpen(false)} />
      </ul>
    </nav>
  );
}

/** The way through the longest page of the site. The layout moves the focus to the chosen section. */
export function OnThisPage() {
  const current = useCurrentSection();
  const oneColumn = useMediaQuery(ONE_COLUMN);
  if (oneColumn) return <SectionMenu current={current} />;
  return (
    <nav className="on-this-page" aria-labelledby="on-this-page-title">
      <p id="on-this-page-title" className="on-this-page-title">
        On this page
      </p>
      <ul>
        <SectionLinks current={current} />
      </ul>
    </nav>
  );
}
