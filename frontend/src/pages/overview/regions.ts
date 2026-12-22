import type { PortSummary } from '../../api/types';

/** The regions of the port list, for the control while the list loads. After that they come from the API. */
export const USUAL_REGIONS: readonly string[] = ['East Coast', 'Gulf Coast', 'West Coast', 'Great Lakes', 'Hawaii'];

/** The regions with how many ports each has, the largest first. */
export function countRegions(ports: readonly PortSummary[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { region } of ports) counts.set(region, (counts.get(region) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export const portCount = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? 'port' : 'ports'}`;
