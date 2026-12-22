import type { ReactNode } from 'react';
import { describeError } from '../api/errors';
import { sentence } from '../lib/display';
import { Icon } from './Icon';

/** empty: a real zero. unavailable: no figure. error: the request failed. Never mix them. */
type StateKind = 'error' | 'unavailable' | 'empty' | 'warning' | 'info';

function Mark({ kind }: { kind: StateKind }) {
  return (
    <span className="state-mark" aria-hidden="true">
      {kind === 'empty' ? (
        '0'
      ) : kind === 'unavailable' ? (
        <span className="state-dash" />
      ) : (
        <Icon name={kind === 'error' ? 'close' : 'info'} size={18} />
      )}
    </span>
  );
}

/** Holds the place of what is coming, so that the page does not jump when it arrives. */
type LoadingShape = 'line' | 'chart' | 'rows' | 'figures';

const PLACEHOLDERS: Record<Exclude<LoadingShape, 'line'>, number> = { chart: 5, rows: 4, figures: 3 };

export function Loading({ label, shape = 'line' }: { label: string; shape?: LoadingShape }) {
  return (
    <div className="state state-loading" role="status">
      <p className="loading-label">
        <svg className="spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
          <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" opacity="0.18" />
          <path d="M8 1.5A6.5 6.5 0 0 1 14.5 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <span>{label}…</span>
      </p>
      {shape === 'line' ? null : (
        <div className={`placeholder placeholder-${shape}`} aria-hidden="true">
          {Array.from({ length: PLACEHOLDERS[shape] }, (_, i) => (
            <span key={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <button type="button" className="button button-outline" onClick={onRetry}>
      Try again
    </button>
  );
}

interface ErrorNoticeProps {
  title: ReactNode;
  onRetry?: () => void;
  children?: ReactNode;
}

/** The look of a failure, for one that did not come from a request. */
export function ErrorNotice({ title, onRetry, children }: ErrorNoticeProps) {
  return (
    <div className="state state-error" role="alert">
      <Mark kind="error" />
      <div className="state-body">
        <p className="state-title">
          <span className="visually-hidden">Error: </span>
          {title}
        </p>
        {children}
        {onRetry ? <RetryButton onRetry={onRetry} /> : null}
      </div>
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
    <ErrorNotice title={title ?? info.title} onRetry={onRetry}>
      {title ? <p>{info.title}</p> : null}
      <p>{info.message}</p>
      {info.hint ? <p>{info.hint}</p> : null}
      {children}
    </ErrorNotice>
  );
}

/** The API answered, but this output is not published (yet). Not an error, not a zero. */
export function Unavailable({ title, reason, children }: { title: string; reason?: string | null; children?: ReactNode }) {
  return (
    <div className="state state-unavailable">
      <Mark kind="unavailable" />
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
      <Mark kind="empty" />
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
      <Mark kind="warning" />
      <div className="state-body">
        <p className="state-title">Could not refresh: {info.title.toLowerCase()}</p>
        <p>
          The figures below were loaded {when ? `at ${when}` : 'earlier'} and may be out of date. {info.message}
        </p>
        {onRetry ? <RetryButton onRetry={onRetry} /> : null}
      </div>
    </div>
  );
}

/** A note that belongs with the figures: a port quirk, a caveat. */
export function Callout({ title, children, tone = 'info' }: { title: string; children: ReactNode; tone?: 'info' | 'warning' }) {
  return (
    <aside className={`state state-${tone}`} aria-label={title}>
      <Mark kind={tone} />
      <div className="state-body">
        <p className="state-title">{title}</p>
        <div>{children}</div>
      </div>
    </aside>
  );
}
