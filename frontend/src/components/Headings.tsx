import type { ReactNode } from 'react';
import { cx } from '../lib/misc';
import { Band } from './Band';

interface PageHeadProps {
  title: ReactNode;
  /** One or two sentences under the title. */
  lede?: ReactNode;
  /** The line above the title: where the page sits. */
  eyebrow?: ReactNode;
  /** Bottom right: a figure or a date that belongs to the whole page. */
  aside?: ReactNode;
  /** `lg` is for a port's name. */
  size?: 'md' | 'lg';
  /** Under the title: status, facts, the one action. */
  children?: ReactNode;
  /** Behind it all: a <DepthDrawing>. */
  backdrop?: ReactNode;
}

/** From here on a title is set smaller on phones, where 60px would break it badly. */
const LONG_TITLE = 16;

/** The dark band that opens every page. It holds the page's only h1. */
export function PageHead({ title, lede, eyebrow, aside, size = 'md', children, backdrop }: PageHeadProps) {
  return (
    <Band
      as="header"
      tone="dark"
      space="none"
      className={cx('page-head', size === 'lg' && 'page-head-lg', typeof title === 'string' && title.length > LONG_TITLE && 'page-head-long')}
    >
      {backdrop}
      <div className="page-head-row">
        <div className="page-head-text">
          {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
          <h1 className="ticked">{title}</h1>
          {lede ? <p className="lede">{lede}</p> : null}
          {children ? <div className="page-head-body">{children}</div> : null}
        </div>
        {aside ? <div className="page-head-aside">{aside}</div> : null}
      </div>
    </Band>
  );
}

interface SectionHeadingProps {
  children: ReactNode;
  id?: string;
  /** Rank in the outline of the page. */
  level?: 2 | 3 | 4;
  /** How large it is, whatever its rank: h2 for the sections of an opening page, h3 in tool areas. */
  size?: 'h1' | 'h2' | 'h3' | 'lead';
  /** The thick mark on the rail. Off for headings that are not at a rail. */
  tick?: boolean;
  lede?: ReactNode;
}

/** A heading that marks its place on the rail. The box around it supplies the --inset. */
export function SectionHeading({ children, id, level = 2, size = 'h3', tick = size !== 'lead', lede }: SectionHeadingProps) {
  const Tag = `h${level}` as const;
  return (
    <div className="section-heading">
      <Tag id={id} className={cx(`heading-${size}`, tick && 'ticked')}>
        {children}
      </Tag>
      {lede ? <p className="lede">{lede}</p> : null}
    </div>
  );
}
