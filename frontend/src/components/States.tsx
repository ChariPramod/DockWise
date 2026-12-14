import type { ReactNode } from 'react';
import { describeError } from '../api/errors';
import { sentence } from '../lib/display';

function Glyph({ kind }: { kind: 'error' | 'unavailable' | 'empty' | 'warning' | 'info' }) {
  const glyph = { error: '!', unavailable: 'i', empty: '–', warning: '!', info: 'i' }[kind];
  return (
    <span className={`state-glyph state-glyph-${kind}`} aria-hidden="true">
      {glyph}
    </span>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="state state-loading" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}…</span>
    </div>
  );
}

interface ErrorStateProps {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  children?: ReactNode;
}

/** A failed request. Styled and worded so it can never pass for a quiet port. */
export function ErrorState({ error, title, onRetry, children }: ErrorStateProps) {
  const info = describeError(error);
  return (
    <div className="state state-error" role="alert">
      <Glyph kind="error" />
      <div className="state-body">
        <p className="state-title">
          <span className="visually-hidden">Error: </span>
          {title ?? info.title}
        </p>
        {title ? <p className="state-subtitle">{info.title}</p> : null}
        <p>{info.message}</p>
        {info.hint ? <p className="state-hint">{info.hint}</p> : null}
        {children}
        {onRetry ? (
          <button type="button" className="button button-secondary" onClick={onRetry}>
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** The API answered, but this output is not published (yet). Not an error, not a zero. */
export function Unavailable({ title, reason, children }: { title: string; reason?: string | null; children?: ReactNode }) {
  return (
    <div className="state state-unavailable">
      <Glyph kind="unavailable" />
      <div className="state-body">
        <p className="state-title">{title}</p>
        {reason ? <p>{sentence(reason)}</p> : null}
        {children}
      </div>
    </div>
  );
}

/** The request worked and there is genuinely nothing to show. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state state-empty">
      <Glyph kind="empty" />
      <div className="state-body">
        <p className="state-title">{title}</p>
        {children}
      </div>
    </div>
  );
}

/** Older figures are still on screen because a refresh failed. */
export function StaleNotice({ error, updatedAt, onRetry }: { error: unknown; updatedAt: number; onRetry?: () => void }) {
  const info = describeError(error);
  const when = updatedAt ? new Date(updatedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : null;
  return (
    <div className="state state-warning" role="status">
      <Glyph kind="warning" />
      <div className="state-body">
        <p className="state-title">Could not refresh: {info.title.toLowerCase()}</p>
        <p>
          The figures below were loaded {when ? `at ${when}` : 'earlier'} and may be out of date. {info.message}
        </p>
        {onRetry ? (
          <button type="button" className="button button-secondary" onClick={onRetry}>
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** A note that belongs with the figures: a port quirk, a caveat. */
export function Callout({ title, children, tone = 'info' }: { title: string; children: ReactNode; tone?: 'info' | 'warning' }) {
  return (
    <aside className={`callout callout-${tone}`} aria-label={title}>
      <Glyph kind={tone} />
      <div className="state-body">
        <p className="state-title">{title}</p>
        <div>{children}</div>
      </div>
    </aside>
  );
}
