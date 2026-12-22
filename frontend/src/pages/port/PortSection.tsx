import { useId, type ReactNode } from 'react';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { SectionHeading } from '../../components/Headings';
import { cx } from '../../lib/misc';

interface PortSectionProps {
  title: string;
  /** One or two sentences under the title, with the figures that answer it. */
  lede?: ReactNode;
  /** Under the lede in the first column: small figures, a link. */
  aside?: ReactNode;
  className?: string;
  /** The evidence: a map, a chart, a table. */
  children: ReactNode;
}

/**
 * A section of a port's page: heading and lede in the first column, the evidence in the
 * second, under each other below 1024px. A hairline across the window parts it from the
 * section before. Rendering errors inside stay inside.
 */
export function PortSection({ title, lede, aside, className, children }: PortSectionProps) {
  const headingId = useId();
  return (
    <section className={cx('port-section split', className)} aria-labelledby={headingId}>
      <div className="split-side port-section-side">
        <SectionHeading id={headingId} lede={lede}>
          {title}
        </SectionHeading>
        {aside}
      </div>
      <div className="split-main">
        <ErrorBoundary label={title}>{children}</ErrorBoundary>
      </div>
    </section>
  );
}
