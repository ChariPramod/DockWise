/** What the national map calls its ports. */
import type { PortSummary } from '../../api/types';
import { capitalize, formatCount, isMissing, MISSING_REASON, statusMeta } from '../../lib/display';
import { NARROW_MAP } from './portMarkers';

export type LocatedPort = PortSummary & { lat: number; lon: number };
export const hasLocation = (port: PortSummary): port is LocatedPort => port.lat !== null && port.lon !== null;

export const portMeta = (port: PortSummary) => statusMeta(port.status, port.monitored);

/** Names that are too long for a small map. */
const SHORT_NAMES: Record<string, string> = { 'los-angeles-long-beach': 'LA-Long Beach' };
export const shortName = (port: PortSummary, width: number) => (width < NARROW_MAP && SHORT_NAMES[port.slug]) || port.port;

/** "Sabine Pass, 23.4 ships waiting, High" */
export function markName(port: PortSummary): string {
  const waiting = formatCount(port.waiting);
  return `${port.port}, ${waiting === null ? 'no figure for ships waiting' : `${waiting} ships waiting`}, ${portMeta(port).label}`;
}

/** The API gives no percentage against a normal level under 0.5 ships. Any other gap means no figures that day. */
export function lowNormal(port: PortSummary): boolean {
  const level = port.normal?.waiting_mean;
  return !isMissing(level) && level < 0.5;
}
export const missingNormal = (port: PortSummary) => capitalize(lowNormal(port) ? MISSING_REASON.vsNormal : MISSING_REASON.waiting);
