import { useEffect, useState, type ReactNode } from 'react';
import { isApiError } from '../api/client';
import { describeError } from '../api/errors';
import { sentence } from '../lib/display';
import { cx } from '../lib/misc';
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

/** From here on the wait is longer than usual, and the page says so. */
const SLOW_MS = 8000;

/**
 * Loading, in words: "Loading the queue history". They stand in the middle of the area that
 * is being filled. Give that area its final height, so that the page does not move when the
 * figures arrive. No grey shapes, zeros or dashes: a dash means that there is no figure.
 */
export function Loading({ label, className }: { label: string; className?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className={cx('loading', className)} role="status">
      <svg className="spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" opacity="0.18" />
        <path d="M8 1.5A6.5 6.5 0 0 1 14.5 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span>{label}…</span>
      {slow ? <span className="loading-slow">This is taking longer than usual.</span> : null}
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

/**
 * The error of one section. `title` says what is missing: "The forecast could not be loaded",
 * never "No forecast", which is an answer. When the whole page has nothing, use <Outage>.
 */
export function ErrorState({ error, title, onRetry, children }: ErrorStateProps) {
  const info = describeError(error);
  const own = isApiError(error) && (error.kind === 'not_found' || error.kind === 'bad_request');
  return (
    <ErrorNotice title={title ?? info.title} onRetry={onRetry}>
      <p>{title && !own ? sentence(info.title) : info.message}</p>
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

/** @deprecated Put one <RefreshBar> on the page instead. */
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
