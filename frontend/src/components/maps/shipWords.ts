/** One ship in words, for its card on the map and for the list. Never its name or number: only the list has those. */
import type { Vessel } from '../../api/types';
import { formatInteger, formatLength, isMissing, sentence } from '../../lib/display';

const CLASSES: Record<string, string> = { cargo: 'Cargo ship', tanker: 'Tanker' };

/** "Tanker, 180 m", or only "Tanker" without a length. */
export function shipTitle({ class: kind, length_m }: Pick<Vessel, 'class' | 'length_m'>): string {
  const name = CLASSES[kind] ?? sentence(kind).replace(/\.$/, '');
  const length = formatLength(length_m);
  return length === null ? name : `${name}, ${length}`;
}

/** What a map of ships says to a screen reader: the marks themselves are only a picture. */
export function shipMapLabel(portName: string, { waiting, berth }: { waiting: number; berth: number }): string {
  return `Map of the waters off ${portName} with ${waiting} ${waiting === 1 ? 'ship' : 'ships'} waiting and ${berth} at berth`;
}

/** "4 hours", "1 hour". */
export function formatWaited(hours: number | null | undefined): string | null {
  const text = formatInteger(hours);
  return text === null ? null : `${text} ${text === '1' ? 'hour' : 'hours'}`;
}

/** The list and the cards speak of waits and chances only when the snapshot has the estimate. */
export function hasEstimates(vessels: readonly Vessel[]): boolean {
  return vessels.some((v) => !isMissing(v.p_berth_24h));
}

/** Why a waiting ship has no chance of a berth. The API sends a short reason, then a detail after a semicolon. */
export function whyNoEstimate(reason: string | null | undefined): string {
  if (!reason) return 'No estimate for this ship.';
  if (reason.startsWith('waited')) {
    const covered = /first (\d+) h/.exec(reason)?.[1];
    return covered ? `Waited too long to judge. The estimate covers only the first ${covered} hours of a wait.` : 'Waited too long to judge.';
  }
  if (reason.startsWith('waiting again after a berth')) {
    return 'Waiting again after a berth. The estimate covers only the wait before the first berth of a visit.';
  }
  return sentence(reason.split(';')[0]);
}
