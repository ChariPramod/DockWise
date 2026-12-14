import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { cx } from '../lib/misc';
import { ErrorState, Loading, StaleNotice } from './States';

interface QueryViewProps<T> {
  query: UseQueryResult<T>;
  loadingLabel: string;
  errorTitle?: string;
  children: (data: T) => ReactNode;
}

/**
 * Loading, error and stale states for one query, in one place.
 *
 * - first load: a loading line;
 * - failure with nothing loaded: an error, never an empty or zero view;
 * - failed refresh with older data: the data, under a warning that it may be out of date;
 * - background refresh or a new window loading: the previous render, dimmed.
 */
export function QueryView<T>({ query, loadingLabel, errorTitle, children }: QueryViewProps<T>) {
  if (query.isPending) return <Loading label={loadingLabel} />;
  if (query.data === undefined) {
    return <ErrorState error={query.error} title={errorTitle} onRetry={() => void query.refetch()} />;
  }
  const refreshing = query.isFetching || query.isPlaceholderData;
  return (
    <div className={cx('query-view', refreshing && 'is-refreshing')} aria-busy={refreshing || undefined}>
      {query.isError ? (
        <StaleNotice error={query.error} updatedAt={query.dataUpdatedAt} onRetry={() => void query.refetch()} />
      ) : null}
      {children(query.data)}
    </div>
  );
}
