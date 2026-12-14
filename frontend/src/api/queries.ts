/** TanStack Query hooks: one per endpoint, with stable keys and request cancellation. */

import { keepPreviousData, useMutation, useQueries, useQuery } from '@tanstack/react-query';
import { api, type AnomalyFilter, type QueueRange, type WaitTimeParams } from './client';

export const queryKeys = {
  meta: ['meta'] as const,
  ports: (monitored: boolean) => ['ports', { monitored }] as const,
  port: (port: string) => ['port', port] as const,
  queue: (port: string, range: QueueRange) => ['queue', port, range] as const,
  forecast: (port: string) => ['forecast', port] as const,
  waitTime: (port: string, params: WaitTimeParams) => ['wait-time', port, params] as const,
  portVessels: (port: string) => ['vessels', port] as const,
  anomalies: (filter: AnomalyFilter) => ['anomalies', filter] as const,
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

export function useAnomalies(filter: AnomalyFilter) {
  return useQuery({
    queryKey: queryKeys.anomalies(filter),
    queryFn: ({ signal }) => api.anomalies(filter, signal),
    placeholderData: keepPreviousData,
  });
}

export function useCompare(ports: string[]) {
  return useQuery({
    queryKey: queryKeys.compare(ports),
    queryFn: ({ signal }) => api.compare(ports, signal),
    enabled: ports.length >= 2 && ports.length <= 8,
    placeholderData: keepPreviousData,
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

export function useExplainTopics(topics: readonly string[]) {
  return useQueries({
    queries: topics.map((topic) => ({
      queryKey: queryKeys.explain(topic),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.explain(topic, signal),
      staleTime: Infinity,
    })),
  });
}

export function useAdvisorChat() {
  return useMutation({
    mutationFn: (vars: { message: string; sessionId: string | null }) => api.advisorChat(vars),
  });
}
