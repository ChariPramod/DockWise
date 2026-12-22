/** What stands under an answer of the advisor: the result of the number check, and the source. */

import type { AdvisorAnswer, AdvisorToolCall, Grounding, PortSummary } from '../../api/types';
import { humanize } from '../../components/KeyValue';

export interface CheckResult {
  icon: 'check' | 'info' | null;
  label: string;
  /** What to do about it. */
  advice?: string;
}

/**
 * The check knows that a number exists in the figures that were looked up, not that it is
 * the right one. So these words say "found", never "correct".
 *
 * Dates, years and text repeated word for word from the data are not counted. An answer can
 * therefore be full of figures and still have none checked: it must not say "no figures".
 */
export function checkResult({ grounding, answer }: { grounding: Grounding; answer: string }): CheckResult {
  const missing = grounding.ungrounded;
  if (missing.length === 1) {
    return {
      icon: 'info',
      label: `1 number not found in the data: ${missing[0]}`,
      advice: 'Check it against the port pages before you rely on it.',
    };
  }
  if (missing.length > 1) {
    return {
      icon: 'info',
      label: `${missing.length} numbers not found in the data: ${missing.join(', ')}`,
      advice: 'Check them against the port pages before you rely on them.',
    };
  }
  if (!grounding.grounded) {
    return { icon: 'info', label: 'Not every number was found in the data', advice: 'Check them against the port pages before you rely on them.' };
  }
  const n = grounding.numbers_checked;
  if (n === 0) return { icon: null, label: /\d/.test(answer) ? 'No numbers checked' : 'No figures to check' };
  return { icon: 'check', label: n === 1 ? '1 number checked, found in the data' : `${n.toLocaleString('en-US')} numbers checked, all found in the data` };
}

const TOOLS: Record<string, string> = {
  get_port_status: 'Port status',
  get_queue_history: 'Queue history',
  get_forecast: '14-day forecast',
  get_wait_estimate: 'Waiting-time estimate',
  compare_ports: 'Port comparison',
  rank_ports: 'Port ranking',
  get_anomalies: 'Flagged periods',
  list_ports: 'Port list',
  explain_method: 'Method notes',
  get_model_quality: 'Model results',
};
/** Lookups about the method, not about a port. */
const NO_PORT = new Set(['explain_method', 'get_model_quality']);

const MAX_NAMES = 3;

/** "Savannah", "Charleston and Savannah", "Charleston, Savannah, Houston and 3 more". */
export function nameList(names: readonly string[]): string {
  const more = names.length - MAX_NAMES;
  const parts = more > 0 ? [...names.slice(0, MAX_NAMES), `${more} more`] : [...names];
  const last = parts.pop();
  return parts.length ? `${parts.join(', ')} and ${last}` : (last ?? '');
}

function argPorts(args: AdvisorToolCall['args']): string[] {
  const given = [args?.port, args?.ports].flat();
  return given.filter((p): p is string => typeof p === 'string' && p !== '');
}

/**
 * "Port status, Savannah": what was looked up, each source once, and for which ports. Null
 * when no lookup worked. Ports come as registry keys; `ports` gives their names.
 */
export function sourceLine(answer: Pick<AdvisorAnswer, 'tool_calls' | 'ports'>, ports: readonly PortSummary[]): string | null {
  const nameOf = (p: string) => ports.find((known) => known.key === p || known.slug === p)?.port ?? p;
  const places = new Map<string, Set<string>>();
  for (const { name, args, ok } of answer.tool_calls) {
    if (ok !== true || !name) continue;
    const words = TOOLS[name] ?? humanize(name);
    const found = places.get(words) ?? new Set<string>();
    places.set(words, found);
    if (NO_PORT.has(name)) continue;
    const asked = argPorts(args);
    const region = typeof args?.region === 'string' ? [args.region] : [];
    for (const p of asked.length ? asked : region.length ? region : answer.ports) found.add(nameOf(p));
  }
  if (places.size === 0) return null;
  const sources = [...places].map(([words, names]) => (names.size ? `${words}, ${nameList([...names])}` : words));
  return `${sources.length > 1 ? 'Sources' : 'Source'}: ${sources.join('; ')}`;
}
