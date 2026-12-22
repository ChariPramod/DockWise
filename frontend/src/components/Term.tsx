import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cx } from '../lib/misc';
import { useDismiss } from '../lib/useDismiss';
import { Icon } from './Icon';

/** Without it (old browsers, jsdom) the note stands in the text. */
const TOP_LAYER = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

/** Room the note keeps to the edge of the window, and below the word. */
const EDGE = 8;
const BELOW = 9;
/** The wash behind an open word is this much wider than the word. */
const WASH = 3;

interface NoteProps {
  /** Head of the note: the full form of the word. */
  title: string;
  /** One or two sentences. */
  text: string;
  /** Where the Methods page says more. */
  to?: string;
}

interface TermProps extends NoteProps {
  /** The word as it stands in the text. */
  children: ReactNode;
  className?: string;
}

/**
 * A word that opens a short note under it. Only for the first use in a section, and never in
 * a heading, a button or a link. The note lies in the top layer, so that a table that scrolls
 * does not cut it off, and in the page after the word, so that Tab leads into it.
 */
export function Term({ children, className, title, text, to }: TermProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const word = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  const id = useId();

  const close = useCallback((by: 'escape' | 'press' | 'button') => {
    setOpen(false);
    if (by !== 'press') word.current?.focus();
  }, []);
  useDismiss(open, wrap, close);

  useLayoutEffect(() => {
    const element = note.current;
    if (!open || !element || !word.current) return;
    if (!TOP_LAYER) return;
    element.showPopover();
    const place = () => {
      const at = word.current?.getBoundingClientRect();
      if (!at) return;
      const { offsetWidth: width } = element;
      const room = document.documentElement.clientWidth;
      const right = at.right + WASH - width;
      let left = at.left - WASH;
      if (left + width > room - EDGE) left = right;
      // On a phone the note is as wide as the text of the page.
      if (width > room - 8 * EDGE) left = (room - width) / 2;
      element.style.left = `${left + window.scrollX}px`;
      element.style.top = `${at.bottom + BELOW + window.scrollY}px`;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);

  return (
    <span className="term-wrap" ref={wrap}>
      <button
        type="button"
        ref={word}
        className={cx('term', className)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-describedby={open ? `${id}-text` : undefined}
        onClick={() => setOpen(!open)}
      >
        {children}
      </button>
      {open ? (
        <span id={id} ref={note} className="term-note" role="note" popover={TOP_LAYER ? 'manual' : undefined}>
          <span className="term-note-head">
            <strong>{title}</strong>
            <button type="button" className="icon-button" onClick={() => close('button')}>
              <Icon name="close" size={15} />
              <span className="visually-hidden">Close</span>
            </button>
          </span>
          <span className="term-note-text" id={`${id}-text`}>
            {text}
          </span>
          {to ? (
            <Link className="arrow-link" to={to}>
              More in Methods
              <Icon name="arrow-right" size={14} />
            </Link>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

/** A missing figure where there is no room for its reason, as in a table: the dash opens it. */
export function NoFigure({ title = 'No figure', text, to }: Partial<Pick<NoteProps, 'title'>> & Omit<NoteProps, 'title'>) {
  return (
    <Term className="term-dash" title={title} text={text} to={to}>
      <span className="dash" aria-hidden="true" />
      <span className="visually-hidden">Not available. Why?</span>
    </Term>
  );
}
