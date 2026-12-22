import { isRecord } from '../../api/client';
import type { ModelCard } from '../../api/types';
import { formatInteger, formatNumber, formatProbability } from '../../lib/display';
import { fieldOf, figureOf } from './cards';

/**
 * The models in plain words. The sentences are written here, the figures come from the model
 * card. They fit one version of a model: for another version, or when the card lacks a figure,
 * the page shows the summary and the caveats of the card itself.
 */
export interface ModelNote {
  /** Its name in /models. */
  key: string;
  name: string;
  /** The version that the sentences describe. */
  version: string;
  /** How well it did, or null when a figure is missing or says something else. */
  result: (card: ModelCard) => string | null;
  /** What to keep in mind. */
  limits: (card: ModelCard) => string | null;
}

const known = <T>(values: readonly (T | null)[]): values is readonly T[] => values.every((value) => value !== null);

const listOf = (days: readonly number[]) => new Intl.ListFormat('en-US').format(days.map(String));
const daysOf = (days: readonly number[]) => `day${days.length === 1 ? '' : 's'} ${listOf(days)}`;
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** 0.0115 and 0.0187: "1.2 to 1.9%". */
const percentRange = (low: number, high: number) => {
  const [from, to] = [formatNumber(low * 100), formatNumber(high * 100)];
  return from === to ? `${from}%` : `${from} to ${to}%`;
};

/** How far the served forecast beats the best simple rule, day by day. Level where the interval of the gain reaches 0. */
function forecastResult(card: ModelCard): string | null {
  const list = fieldOf(card, 'served_out_of_sample', 'by_horizon');
  if (!Array.isArray(list) || list.length === 0 || !list.every(isRecord)) return null;
  const horizons = list.map((row) => ({
    day: figureOf(row, 'horizon'),
    skill: figureOf(row, 'skill'),
    low: figureOf(row, 'skill_lo'),
    high: figureOf(row, 'skill_hi'),
    coverage: figureOf(row, 'coverage_served'),
  }));
  const days = horizons.map(({ day }) => day);
  const gains = horizons.filter(({ low }) => low !== null && low > 0);
  const level = horizons.filter(({ low, high }) => low !== null && low <= 0 && high !== null && high >= 0);
  const skills = gains.map(({ skill }) => skill);
  const held = formatProbability(horizons.find(({ day }) => day === 7)?.coverage);
  // A day on which the simple rule was better needs another sentence.
  if (!known(days) || !known(skills) || !gains.length || gains.length + level.length < horizons.length || held === null) return null;

  const better = gains.map(({ day }) => day as number);
  const same = level.map(({ day }) => day as number);
  const [first, last] = [Math.min(...better), Math.max(...better)];
  const between = same.filter((day) => day > first && day < last);
  const span = first === last ? `day ${first}` : `days ${first} to ${last}`;
  return [
    `The error is ${percentRange(Math.min(...skills), Math.max(...skills))} below the best simple rule on ${span}${between.length ? `, except ${daysOf(between)}` : ''}.`,
    same.length ? `${upperFirst(`on ${daysOf(same)}`)} it is level.` : '',
    `The 80% interval held ${held} of actual values at 7 days.`,
  ]
    .filter(Boolean)
    .join(' ');
}

function arrivalResult(card: ModelCard): string | null {
  const figures = [
    formatInteger(figureOf(card, 'calls', 'test')),
    formatNumber(figureOf(card, 'scores', 'model', 'brier'), 3),
    formatNumber(figureOf(card, 'scores', 'history', 'brier'), 3),
    formatProbability(figureOf(card, 'scores', 'model', 'share_below_p90')),
  ];
  if (!known(figures)) return null;
  const [calls, model, history, below] = figures;
  return `On ${calls} test calls the Brier score is ${model}, against ${history} for the port’s own history. Lower is better. ${below} of waits stayed under the predicted 90th percentile.`;
}

function remainingResult(card: ModelCard): string | null {
  const interval = fieldOf(card, 'scores', 'improvement_ci95');
  const [low, high] = Array.isArray(interval) ? interval : [];
  if (typeof low !== 'number' || typeof high !== 'number' || low <= 0) return null;
  // The two ends belong to one gain. They are not a small and a large gain.
  return `The log loss is lower than that of a table of past waits by port, class and hours waited. Lower is better. The 95% interval of the gain is ${percentRange(low, high)}.`;
}

/** Of the pairs of an event and a port: how many the threshold caught, and how many our detectors did. */
function caught(card: ModelCard) {
  const events = fieldOf(card, 'by_event');
  const figures = [
    Array.isArray(events) ? events.length : null,
    figureOf(card, 'gate', 'event_ports'),
    figureOf(card, 'gate', 'detected_by_baseline'),
    figureOf(card, 'gate', 'detected_by_detectors'),
  ];
  if (!known(figures) || fieldOf(card, 'gate', 'served') !== 'baseline') return null;
  const [disruptions, pairs, threshold, detectors] = figures as [number, number, number, number];
  return pairs > 0 ? { disruptions, pairs, threshold, detectors } : null;
}

function unusualResult(card: ModelCard): string | null {
  const found = caught(card);
  if (!found) return null;
  const { disruptions, pairs, threshold, detectors } = found;
  return `The site uses a simple threshold. On ${disruptions} known disruptions it caught ${threshold} of ${pairs} event and port pairs, or ${formatProbability(threshold / pairs)}. The detectors we built caught ${detectors}, or ${formatProbability(detectors / pairs)}, so they are kept for tests only.`;
}

export const MODEL_NOTES: readonly ModelNote[] = [
  {
    key: 'queue_forecast',
    name: 'Queue forecast',
    version: 'gbm_quantile_cqr_v1',
    result: forecastResult,
    limits: () => 'The gain is small. Where 3 or more ships normally wait, the median comes from a simple rule and the model mostly adds the interval.',
  },
  {
    key: 'wait_time',
    name: 'Wait for an arriving ship',
    version: 'hurdle_gbm_v1',
    result: arrivalResult,
    limits: () => 'It assumes that the queue stays as it was when the forecast was made.',
  },
  {
    key: 'remaining_wait',
    name: 'Remaining wait',
    version: 'hazard_gbm_v2',
    result: remainingResult,
    limits: (card) => {
      const ports = formatInteger(figureOf(card, 'data', 'ports'));
      return ports && `It covers ${ports} ports, and waits up to day 14. Other waiting ships get a reason instead of an estimate.`;
    },
  },
  {
    key: 'anomaly',
    name: 'Unusual days',
    version: 'robust_z_cusum_v1.1',
    result: unusualResult,
    limits: (card) => {
      const found = caught(card);
      return found && found.threshold * 2 < found.pairs ? 'More than half of the pairs were missed. A port without a flag can still have a problem.' : null;
    },
  },
];
