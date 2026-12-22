import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cx } from '../lib/misc';

interface BandProps extends ComponentPropsWithoutRef<'section'> {
  as?: 'div' | 'section' | 'header';
  /** Fixes the band to one scheme. Without it the band follows the system setting. */
  tone?: 'dark' | 'light';
  /** Space above and below: 48px in tool areas, more between the sections of an opening page. */
  space?: 'none' | 'tool' | 'section';
  /** The graduated line at both margins. */
  rails?: boolean;
  /** A hairline under the band, across the whole window. */
  line?: boolean;
  children: ReactNode;
}

/**
 * A strip as wide as the window. What is inside runs from rail to rail; put text in an
 * `.inset`, a `.split` or a <Panel> so that it lines up with the page title.
 */
export function Band({ as: Tag = 'div', tone, space = 'tool', rails = true, line = false, className, children, ...rest }: BandProps) {
  return (
    <Tag
      {...rest}
      className={cx('band', space !== 'none' && `band-${space}`, rails && 'band-rails', line && 'band-line', className)}
      data-band={tone}
    >
      {children}
    </Tag>
  );
}
