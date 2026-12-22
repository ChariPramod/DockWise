/** TanStack Query hooks: one per endpoint, with stable keys and request cancellation. */

import { keepPreviousData, useInfiniteQuery, useMutation, useQueries, useQuery, type UseMutationOptions } from '@tanstack/react-query';
import { api, type AnomalyFilter, type QueueRange, type WaitTimeParams } from './client';
import type { AdvisorAnswer } from './types';

export const queryKeys = {
  meta: ['meta'] as const,
  ports: (monitored: boolean) => ['ports', { monitored }] as const,
  port: (port: string) => ['port', port] as const,
  queue: (port: string, range: QueueRange) => ['queue', port, range] as const,
  forecast: (port: string) => ['forecast', port] as const,
  waitTime: (port: string, params: WaitTimeParams) => ['wait-time', port, params] as const,
  portVessels: (port: string) => ['vessels', port] as const,
  anomalies: (filter: AnomalyFilter) => ['anomalies', filter] as const,
  anomalyPages: (filter: AnomalyFilter) => ['anomalies', 'pages', filter] as const,
  compare: (ports: string[]) => ['compare', ports] as const,
  models: ['models'] as const,
  validation: ['validation'] as const,
  explain: (topic: string) => ['explain', topic] as const,
};

export function useMeta() {
  return useQuery({ queryKey: queryKeys.meta, queryFn: ({ signal }) => api.meta(signal) });
}

export function usePorts(monitored = true) {
  return useQuery({
    queryKey: queryKeys.ports(monitored),
    queryFn: ({ signal }) => api.ports({ monitored }, signal),
  });
}

export function usePortStatus(port: string) {
  return useQuery({
    queryKey: queryKeys.port(port),
    queryFn: ({ signal }) => api.port(port, signal),
    enabled: port !== '',
  });
}

export function useQueue(port: string, range: QueueRange) {
  return useQuery({
    queryKey: queryKeys.queue(port, range),
    queryFn: ({ signal }) => api.queue(port, range, signal),
    // Keep the previous window on screen (dimmed) while a new one loads.
    placeholderData: keepPreviousData,
  });
}

/** One queue-history query per port, for overlays. */
export function useQueues(ports: string[], range: QueueRange) {
  return useQueries({
    queries: ports.map((port) => ({
      queryKey: queryKeys.queue(port, range),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.queue(port, range, signal),
      placeholderData: keepPreviousData,
    })),
  });
}

export function useForecast(port: string) {
  return useQuery({ queryKey: queryKeys.forecast(port), queryFn: ({ signal }) => api.forecast(port, signal) });
}

export function useWaitTime(port: string, params: WaitTimeParams) {
  return useQuery({
    queryKey: queryKeys.waitTime(port, params),
    queryFn: ({ signal }) => api.waitTime(port, params, signal),
    placeholderData: keepPreviousData,
  });
}

export function usePortVessels(port: string) {
  return useQuery({ queryKey: queryKeys.portVessels(port), queryFn: ({ signal }) => api.portVessels(port, signal) });
}

/**
 * No placeholder data: the previous filter's flags would show under the new port's title
 * (and the new date's wording), so a new filter shows a loading state until it answers.
 */
export function useAnomalies(filter: AnomalyFilter) {
  return useQuery({
    queryKey: queryKeys.anomalies(filter),
    queryFn: ({ signal }) => api.anomalies(filter, signal),
  });
}

/** Flagged periods asked for at a time; the API sends at most 500. */
export const ANOMALY_PAGE = 100;

/** All flagged periods that fit a filter, a page at a time, newest first. */
export function useAnomalyPages(filter: Pick<AnomalyFilter, 'port' | 'region' | 'since'>) {
  return useInfiniteQuery({
    queryKey: queryKeys.anomalyPages(filter),
    queryFn: ({ signal, pageParam }) => api.anomalies({ ...filter, limit: ANOMALY_PAGE, offset: pageParam }, signal),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
      return last.items.length > 0 && loaded < last.total ? loaded : undefined;
    },
  });
}

/**
 * While a new selection loads, the previous rows stay on screen (`isPlaceholderData`); the
 * page pairs them with ports by identity, so a row never shows under another port's name.
 * With too few or too many ports there is nothing to compare, and no rows are kept.
 */
export function useCompare(ports: string[]) {
  const enabled = ports.length >= 2 && ports.length <= 8;
  return useQuery({
    queryKey: queryKeys.compare(ports),
    queryFn: ({ signal }) => api.compare(ports, signal),
    enabled,
    placeholderData: enabled ? keepPreviousData : undefined,
  });
}

export function useModels() {
  return useQuery({ queryKey: queryKeys.models, queryFn: ({ signal }) => api.models(signal) });
}

export function useValidation() {
  return useQuery({ queryKey: queryKeys.validation, queryFn: ({ signal }) => api.validation(signal) });
}

export function useExplain(topic: string) {
  return useQuery({
    queryKey: queryKeys.explain(topic),
    queryFn: ({ signal }) => api.explain(topic, signal),
    enabled: topic.trim().length >= 2,
    staleTime: Infinity,
  });
}

export interface AdvisorQuestion {
  message: string;
  sessionId: string | null;
}

type AdvisorHandlers = Pick<UseMutationOptions<AdvisorAnswer, Error, AdvisorQuestion>, 'onSuccess' | 'onError' | 'onSettled'>;

/**
 * Asking the advisor. Give what to do with the answer here, not to mutate(): TanStack
 * Query drops mutate()'s callbacks when the page unmounts, but runs these whenever the
 * request settles, so an answer that arrives after the user has left is still kept.
 */
export function useAdvisorChat(handlers: AdvisorHandlers = {}) {
  return useMutation({
    mutationKey: ['advisor-chat'],
    mutationFn: (vars: AdvisorQuestion) => api.advisorChat(vars),
    ...handlers,
  });
}
