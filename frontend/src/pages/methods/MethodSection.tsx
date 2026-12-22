import type { ReactNode } from 'react';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { SectionHeading } from '../../components/Headings';
import { SECTIONS, titleId } from './sections';

interface MethodSectionProps {
  /** One of SECTIONS, which has its title. The links under "On this page" and in the footer lead here. */
  id: string;
  lede?: ReactNode;
  /** Its figures are loading. */
  busy?: boolean;
  children: ReactNode;
}

/** One section of the Methods page. It waits and fails alone. */
export function MethodSection({ id, lede, busy = false, children }: MethodSectionProps) {
  const name = SECTIONS.find((section) => section.id === id)?.name ?? '';
  return (
    <section id={id} tabIndex={-1} className="method-section" aria-labelledby={titleId(id)} aria-busy={busy || undefined}>
      <SectionHeading id={titleId(id)} lede={lede}>
        {name}
      </SectionHeading>
      <ErrorBoundary label={name}>{children}</ErrorBoundary>
    </section>
  );
}

/** A label and its text on one line, or above each other on a phone. */
export function MethodFacts({ facts }: { facts: readonly { label: string; value: ReactNode }[] }) {
  return (
    <dl className="method-facts">
      {facts.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
