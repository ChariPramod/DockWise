import type { ModelCard } from '../../api/types';
import { figureOf } from './cards';

/**
 * The limits in the text about when a ship is waiting, as the counting rules rules_v3.2 set
 * them. The page shows those of the snapshot and falls back on these while /models has not
 * answered. The live contract test compares the two.
 */
export const COUNTING_RULES = {
  still_kn: 0.5,
  loiter_kn: 3,
  loiter_nm_per_hour: 1.25,
  berth_dock_m: 500,
  min_length_m: 100,
  max_wait_days: 30,
} as const;

export type CountingRules = Record<keyof typeof COUNTING_RULES, number>;

export function countingRules(labels: ModelCard | undefined): CountingRules {
  const entries = Object.entries(COUNTING_RULES).map(([key, typed]) => [key, figureOf(labels, 'thresholds', key) ?? typed]);
  return Object.fromEntries(entries) as CountingRules;
}
