/** The orders of the port list, and the words for them. */
import type { PortSummary } from '../../api/types';
import { compareNullable, statusMeta } from '../../lib/display';

export type SortKey = 'port' | 'region' | 'waiting' | 'at_berth' | 'status' | 'change_vs_prior_7d' | 'vs_normal_pct';
export type SortDir = 1 | -1;
export interface Sort {
  key: SortKey;
  dir: SortDir;
}

interface SortInfo {
  /** Head of the column. */
  label: string;
  /** After "by": "Top 12 by ships waiting". */
  by: string;
  /** The order of the first press on a column head. */
  firstDir: SortDir;
  /** The two orders in the "Sort by" list: from the lowest up, and from the highest down. */
  up: string;
  down: string;
}

export const SORTS: Readonly<Record<SortKey, SortInfo>> = {
  waiting: { label: 'Ships waiting', by: 'ships waiting', firstDir: -1, up: 'fewest first', down: 'most first' },
  at_berth: { label: 'At berth', by: 'ships at berth', firstDir: -1, up: 'fewest first', down: 'most first' },
  status: { label: 'Status', by: 'status', firstDir: -1, up: 'Normal first', down: 'High first' },
  change_vs_prior_7d: { label: 'Change, 7 days', by: 'change over 7 days', firstDir: -1, up: 'largest fall first', down: 'largest rise first' },
  vs_normal_pct: { label: 'Against normal', by: 'difference from normal', firstDir: -1, up: 'lowest first', down: 'highest first' },
  port: { label: 'Port', by: 'name', firstDir: 1, up: 'A to Z', down: 'Z to A' },
  region: { label: 'Region', by: 'region', firstDir: 1, up: 'A to Z', down: 'Z to A' },
};
export const SORT_KEYS = Object.keys(SORTS) as SortKey[];
export const LONGEST_FIRST: Sort = { key: 'waiting', dir: -1 };

export const orderWords = ({ key, dir }: Sort): string => (dir === 1 ? SORTS[key].up : SORTS[key].down);

function sortValue(port: PortSummary, key: SortKey): number | string | null {
  if (key === 'status') {
    const { rank } = statusMeta(port.status, port.monitored);
    return rank < 0 ? null : rank;
  }
  return port[key];
}

/** Missing figures go last in both directions. */
export function sortPorts(ports: readonly PortSummary[], key: SortKey, dir: SortDir): PortSummary[] {
  return [...ports].sort((a, b) => compareNullable(sortValue(a, key), sortValue(b, key), dir) || a.port.localeCompare(b.port));
}
