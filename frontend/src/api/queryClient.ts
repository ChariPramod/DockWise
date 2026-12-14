import { QueryClient } from '@tanstack/react-query';
import { isApiError } from './client';

/**
 * Retry transient failures (network, timeout, 5xx other than "no snapshot"), never
 * answers that will not change on a retry (unknown port, bad parameters, wrong API).
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isApiError(error)) {
    if (['not_found', 'bad_request', 'bad_response', 'no_snapshot'].includes(error.kind)) return false;
    if (error.kind === 'http' && error.status !== null && error.status < 500) return false;
  }
  return failureCount < 2;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // A snapshot changes at most a few times a day; five minutes avoids refetch churn
        // while still picking up a newly published snapshot on window focus.
        staleTime: 5 * 60_000,
        gcTime: 30 * 60_000,
        retry: shouldRetry,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
        refetchOnWindowFocus: true,
      },
      mutations: { retry: false },
    },
  });
}
