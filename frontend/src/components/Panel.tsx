import { useId, type ReactNode } from 'react';
import { cx } from '../lib/misc';
import { ErrorBoundary } from './ErrorBoundary';
import { SectionHeading } from './Headings';
import { DataDate } from './Num';

interface PanelProps {
  title: string;
  /** Data date the panel describes; undefined while it is not known yet (loading, error). */
  dataDate?: string | null;
  dataDateLabel?: string;
  actions?: ReactNode;
  description?: ReactNode;
  className?: string;
  /** For links to this section, such as /methods#validation. */
  id?: string;
  children: ReactNode;
}

/**
 * A titled section with its data date, inside a <Band space="none">. Sections have no box:
 * a hairline parts them. Rendering errors inside stay inside.
 */
export function Panel({ title, dataDate, dataDateLabel, actions, description, className, id, children }: PanelProps) {
  const headingId = useId();
  return (
    <section id={id} tabIndex={id ? -1 : undefined} className={cx('panel', className)} aria-labelledby={headingId}>
      <header className="panel-header">
        <div className="panel-heading">
          <SectionHeading id={headingId}>{title}</SectionHeading>
          {dataDate !== undefined ? <DataDate date={dataDate} label={dataDateLabel} /> : null}
        </div>
        {actions ? <div className="panel-actions">{actions}</div> : null}
      </header>
      {description ? <div className="panel-description">{description}</div> : null}
      <ErrorBoundary label={title}>{children}</ErrorBoundary>
    </section>
  );
}
