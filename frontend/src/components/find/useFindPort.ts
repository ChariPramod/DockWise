import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { api, isApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import type { PortSummary } from '../../api/types';
import { countRegions, matchPorts, searchKey, type PortMatch, type RegionCount } from './matchPorts';

/** With more matches than this, the count says how many there are. */
const MAX_SHOWN = 8;
/** The API is asked for another name once nothing was typed for this long. */
const PAUSE_MS = 300;

export type FindView =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ports'; matches: PortMatch[]; total: number }
  /** `why`: nothing typed, the API is being asked for another name, or no port matches. */
  | { kind: 'regions'; why: 'empty' | 'asking' | 'none'; regions: RegionCount[]; covered: number };

export function countPorts(count: number): string {
  return `${count} ${count === 1 ? 'port' : 'ports'}`;
}

/** "4 ports", or "8 of 23 ports" when the list is cut. */
export function countShown(shown: number, total: number): string {
  return shown < total ? `${shown} of ${countPorts(total)}` : countPorts(total);
}

/** The value, once it has stayed the same for a while. */
function useSettled(value: string, ms: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/**
 * The API knows names that are not in the list ("NYC") and forgives typing errors. "No such
 * port" is an answer too, so it is kept and not asked for again.
 */
async function askForName(name: string, signal: AbortSignal): Promise<{ port: PortSummary | null; candidates: string[] }> {
  try {
    return { port: await api.port(name, signal), candidates: [] };
  } catch (error) {
    if (isApiError(error, 'not_found')) return { port: null, candidates: error.candidates };
    throw error;
  }
}

/** What was typed, what to show for it and which row is active. The same for the field and the phone's dialog. */
export function useFindPort(open: boolean) {
  const [text, setText] = useState('');
  const [moved, setMoved] = useState<{ on: string; index: number } | null>(null);

  // The list usePorts() reads, but asked for only once the field is in use.
  const list = useQuery({
    queryKey: queryKeys.ports(true),
    queryFn: ({ signal }) => api.ports({ monitored: true }, signal),
    enabled: open,
  });
  const ports = list.data?.ports;
  const matches = useMemo(() => matchPorts(ports ?? [], text), [ports, text]);
  const regions = useMemo(() => countRegions(ports ?? []), [ports]);

  const name = text.trim();
  const typed = searchKey(text) !== '';
  const unknown = open && ports !== undefined && typed && matches.length === 0;
  const settled = useSettled(name, PAUSE_MS);
  const other = useQuery({
    queryKey: ['find-port', name],
    queryFn: ({ signal }) => askForName(name, signal),
    enabled: unknown && settled === name,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const view = ((): FindView => {
    if (!ports) return { kind: list.isError ? 'failed' : 'loading' };
    let found = matches;
    if (unknown && other.data) {
      const { port, candidates } = other.data;
      // A suggested port without a row in the list has no figures to show, so it is left out.
      const suggested = port ? [port] : candidates.flatMap((candidate) => ports.find((p) => p.port === candidate) ?? []);
      found = suggested.map((p) => ({ port: p, typed: null }));
    }
    if (found.length > 0) return { kind: 'ports', matches: found.slice(0, MAX_SHOWN), total: found.length };
    const why = !typed ? 'empty' : other.data || other.isError ? 'none' : 'asking';
    return { kind: 'regions', why, regions, covered: ports.length };
  })();

  /** Where each row leads, in order. */
  const targets =
    view.kind === 'ports'
      ? view.matches.map(({ port }) => `/ports/${encodeURIComponent(port.slug)}`)
      : view.kind === 'regions'
        ? view.regions.map(({ region }) => `/?region=${encodeURIComponent(region)}#map`)
        : [];

  // The first port is active at once, a region only when the reader moves to it. A move
  // counts for the rows it was made in.
  const on = `${view.kind} ${text}`;
  const chosen = moved?.on === on ? moved.index : view.kind === 'ports' ? 0 : -1;
  const active = chosen < targets.length ? chosen : -1;

  return {
    text,
    setText,
    view,
    targets,
    /** The index of the active row, or -1. */
    active,
    setActive: (index: number) => setMoved({ on, index }),
    retry: () => void list.refetch(),
  };
}

export type FindPortSearch = ReturnType<typeof useFindPort>;
