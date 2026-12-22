import type { ValidationPoint, ValidationResponse } from '../../api/types';
import { figureOf } from './cards';

/** The like-for-like count: ships tagged as container ships. The API also compares two wider counts. */
const MEASURE = 'waiting_container_mean';

interface Series {
  key: string;
  name: string;
  /** Its name in `agreement`. */
  segment: string;
  /** Dates that were not used to set our counting rules. */
  heldOut: boolean;
}

export const COMPARED_SERIES = [
  { key: 'savannah', name: 'Savannah', segment: 'Savannah awaiting berth, held-out period', heldOut: true },
  { key: 'laLb', name: 'LA-LB', segment: 'LA-LB awaiting berth, held-out period', heldOut: true },
  { key: 'national', name: 'National', segment: 'All U.S. ports awaiting berth, held-out period', heldOut: true },
  { key: 'nationalBefore', name: 'National, 2021 to 2023', segment: 'All U.S. ports awaiting berth', heldOut: false },
  { key: 'nearShore', name: 'LA-LB, near shore', segment: 'LA-LB awaiting berth, queue near shore', heldOut: false },
  { key: 'offshore', name: 'LA-LB, offshore', segment: 'LA-LB awaiting berth, queue held offshore', heldOut: false },
] as const satisfies readonly Series[];

export type SeriesKey = (typeof COMPARED_SERIES)[number]['key'];

export interface Comparison extends Series {
  days: number | null;
  officialMean: number | null;
  ourMean: number | null;
  /** Ours less the official one, on average. */
  bias: number | null;
  meanGap: number | null;
  within2: number | null;
  correlation: number | null;
}

/** The rows of the table, in its order. A series that the snapshot does not have is left out. */
export function comparisons({ agreement = [] }: Pick<ValidationResponse, 'agreement'>): Comparison[] {
  return COMPARED_SERIES.flatMap((series) => {
    const row = agreement.find((entry) => entry.segment === series.segment && entry.measure === MEASURE);
    if (!row) return [];
    return {
      ...series,
      days: figureOf(row, 'days'),
      officialMean: figureOf(row, 'official_mean'),
      ourMean: figureOf(row, 'ais_mean'),
      bias: figureOf(row, 'bias'),
      meanGap: figureOf(row, 'mean_abs_diff'),
      within2: figureOf(row, 'within_2'),
      correlation: figureOf(row, 'pearson'),
    };
  });
}

export const isHeldOut = (point: ValidationPoint) => point.segment.endsWith('held-out period');

/** First and last date of some points. */
export function datesOf(points: readonly ValidationPoint[]): [string, string] | null {
  const dates = points.map((point) => point.date).sort();
  const [first, last] = [dates[0], dates.at(-1)];
  return first && last ? [first, last] : null;
}
