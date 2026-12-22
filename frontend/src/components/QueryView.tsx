import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { cx } from '../lib/misc';
import { ErrorState, Loading } from './States';

interface QueryViewProps<T> {
  query: UseQueryResult<T>;
  loadingLabel: string;
  errorTitle?: string;
  children: (data: T) => ReactNode;
}

/**
 * The states of one request, in one place.
 *
 * - first load: words that say what is loading;
 * - failure with nothing loaded: an error, never an empty or zero view;
 * - failed refresh with older data: the data. The page says so once, with <RefreshBar>;
 * - new window or port loading over older figures: those, at half opacity.
 */
export function QueryView<T>({ query, loadingLabel, errorTitle, children }: QueryViewProps<T>) {
  if (query.isPending) return <Loading label={loadingLabel} />;
  if (query.data === undefined) {
    return <ErrorState error={query.error} title={errorTitle} onRetry={() => void query.refetch()} />;
  }
  const refreshing = query.isPlaceholderData;
  return (
    <div className={cx('query-view', refreshing && 'is-refreshing')} aria-busy={refreshing || undefined}>
      {children(query.data)}
    </div>
  );
}
