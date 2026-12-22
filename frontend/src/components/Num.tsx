import type { ReactNode } from 'react';
import { formatCount, formatDate, formatDaysOld } from '../lib/display';
import { cx } from '../lib/misc';

/**
 * An explicit "not available" mark: a dash on screen, words for screen readers and on
 * hover. `inline` writes the reason out, for places with room for a sentence.
 */
export function Missing({ reason, inline = false }: { reason?: string; inline?: boolean }) {
  const text = reason ? `Not available: ${reason}` : 'Not available';
  return (
    <span className={cx('missing', inline && 'missing-inline')} title={inline ? undefined : text}>
      <span aria-hidden="true">—</span>
      <span className={inline ? undefined : 'visually-hidden'}>{text}</span>
    </span>
  );
}

interface NumProps {
  value: number | null | undefined;
  format?: (value: number | null | undefined) => string | null;
  unit?: string;
  /** Why the value can be missing, shown in the tooltip. */
  missing?: string;
  /** The figure counts waiting ships: italic, in the waiting colour. */
  waiting?: boolean;
}

/** A formatted figure, or <Missing> when the API sent null. Never renders a missing value as 0. */
export function Num({ value, format = formatCount, unit, missing, waiting = false }: NumProps) {
  const text = format(value);
  if (text === null) return <Missing reason={missing} />;
  return (
    <span className={cx('num', waiting && 'figure-waiting')}>
      {text}
      {unit ? <span className="unit"> {unit}</span> : null}
    </span>
  );
}

interface FigureProps {
  label: ReactNode;
  /** A <Num>, or any other text. */
  children: ReactNode;
  /** Under the figure: what it is an average of, what it is compared with. */
  note?: ReactNode;
  /** `waiting` and `berth` put the key of that series before the label. */
  kind?: 'plain' | 'waiting' | 'berth';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** `li` inside a `<ul className="figures">`. */
  as?: 'div' | 'li';
}

/** One figure with its label. Pass a <Num waiting> for ships waiting, so that it is italic. */
export function Figure({ label, children, note, kind = 'plain', size = 'md', as: Tag = 'div' }: FigureProps) {
  return (
    <Tag className={`figure figure-${size}`}>
      <span className="figure-label">
        {kind === 'plain' ? null : <span className={`figure-key figure-key-${kind}`} aria-hidden="true" />}
        {label}
      </span>
      <span className="figure-value">{children}</span>
      {note ? <span className="figure-note">{note}</span> : null}
    </Tag>
  );
}

interface DateTextProps {
  iso: string | null | undefined;
  weekday?: boolean;
  /** "September 30, 2026", for sentences. */
  long?: boolean;
}

/** A calendar date in a <time> element, or <Missing>. */
export function DateText({ iso, weekday = false, long = false }: DateTextProps) {
  const text = formatDate(iso, { weekday, long });
  if (!iso || text === null) return <Missing reason="no date given" />;
  return <time dateTime={iso.slice(0, 10)}>{text}</time>;
}

interface DataDateProps {
  date: string | null;
  /** "Latest day compared", "For a ship arriving": what the date is, when it is not the data date. */
  label?: string;
  weekday?: boolean;
  /** How old the archive is, from `freshness.days_old`. */
  daysOld?: number | null;
}

/** The date a set of figures describes. It goes beside every title that has figures under it. */
export function DataDate({ date, label = 'Data date', weekday = false, daysOld }: DataDateProps) {
  const age = formatDaysOld(daysOld);
  return (
    <p className="data-date">
      <span className="data-date-label">{label}</span> <DateText iso={date} weekday={weekday} />
      {age ? <span className="data-date-age"> Archive, {age}</span> : null}
    </p>
  );
}
