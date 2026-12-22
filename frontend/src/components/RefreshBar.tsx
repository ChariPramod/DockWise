import { notifyManager, useQueryClient, type Query } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { formatClock } from '../lib/display';
import { Icon } from './Icon';

/** Its figures are on the page, and a later request for them failed. Asking for more rows is not a refresh. */
function failedToRefresh(query: Query): boolean {
  const { status, data, fetchMeta } = query.state;
  return status === 'error' && data !== undefined && !fetchMeta?.fetchMore;
}

/**
 * One bar for all figures on the page that could not be refreshed. They stay as they are; the
 * bar says when the oldest of them was loaded. Goes once on a page, above the first figures.
 */
export function RefreshBar({ className = '' }: { className?: string }) {
  const client = useQueryClient();
  const cache = client.getQueryCache();
  const failed = () => cache.findAll({ type: 'active', predicate: failedToRefresh });
  // A string, so that the bar draws again only when what it says has changed.
  const state = useSyncExternalStore(
    useCallback((onChange) => cache.subscribe(notifyManager.batchCalls(onChange)), [cache]),
    () => {
      const queries = failed();
      if (queries.length === 0) return '';
      const oldest = Math.min(...queries.map((q) => q.state.dataUpdatedAt));
      return `${oldest} ${queries.some((q) => q.state.fetchStatus === 'fetching') ? 'busy' : 'idle'}`;
    },
  );
  if (!state) return null;

  const [loadedAt, fetching] = state.split(' ');
  const busy = fetching === 'busy';
  return (
    <div className={`refresh-bar ${className}`.trim()} role="status">
      <Icon name="info" size={18} />
      <p>
        <strong>Could not refresh.</strong> The figures below were loaded {formatClock(Number(loadedAt))} and may be out of date.
      </p>
      <button
        type="button"
        className="button button-outline"
        aria-disabled={busy || undefined}
        onClick={() => (busy ? undefined : void client.refetchQueries({ type: 'active', predicate: failedToRefresh }))}
      >
        {busy ? 'Trying again' : 'Try again'}
      </button>
    </div>
  );
}
