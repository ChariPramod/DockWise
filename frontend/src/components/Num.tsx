import { formatCount, formatDate } from '../lib/display';

/** An explicit "not available" mark: a dash on screen, words for screen readers and on hover. */
export function Missing({ reason }: { reason?: string }) {
  const text = reason ? `Not available: ${reason}` : 'Not available';
  return (
    <span className="missing" title={text}>
      <span aria-hidden="true">—</span>
      <span className="visually-hidden">{text}</span>
    </span>
  );
}

interface NumProps {
  value: number | null | undefined;
  format?: (value: number | null | undefined) => string | null;
  unit?: string;
  /** Why the value can be missing, shown in the tooltip. */
  missing?: string;
}

/** A formatted figure, or <Missing> when the API sent null. Never renders a missing value as 0. */
export function Num({ value, format = formatCount, unit, missing }: NumProps) {
  const text = format(value);
  if (text === null) return <Missing reason={missing} />;
  return (
    <span className="num">
      {text}
      {unit ? <span className="unit"> {unit}</span> : null}
    </span>
  );
}

/** A calendar date in a <time> element, or <Missing>. */
export function DateText({ iso, weekday = false }: { iso: string | null | undefined; weekday?: boolean }) {
  const text = formatDate(iso, { weekday });
  if (!iso || text === null) return <Missing reason="no date given" />;
  return <time dateTime={iso.slice(0, 10)}>{text}</time>;
}

/** The data date a panel describes. */
export function DataDatePill({ date, label = 'Data date' }: { date: string | null; label?: string }) {
  return (
    <p className="data-date-pill">
      <span className="data-date-label">{label}</span> <DateText iso={date} />
    </p>
  );
}
