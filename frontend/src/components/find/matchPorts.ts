import type { PortSummary } from '../../api/types';

export interface PortMatch {
  port: PortSummary;
  /** Where the typed text stands in the name, from and up to; null when something else matched. */
  typed: readonly [number, number] | null;
}

export interface RegionCount {
  region: string;
  ports: number;
}

interface Folded {
  text: string;
  /** For each character of `text`, its place in the original. */
  at: number[];
}

/**
 * Lower case, no accents, and one space for whatever stands between two words, so that
 * "new york new jersey" finds "New York-New Jersey" and nothing hangs on a last comma.
 */
function fold(original: string): Folded {
  let text = '';
  const at: number[] = [];
  for (let i = 0; i < original.length; i += 1) {
    const plain = original.charAt(i).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    for (const char of plain) {
      const next = /[\p{L}\p{N}]/u.test(char) ? char : ' ';
      if (next === ' ' && (text === '' || text.endsWith(' '))) continue;
      text += next;
      at.push(i);
    }
  }
  return { text: text.trimEnd(), at };
}

/** What a typed text is compared by. Empty when it has no letter and no digit. */
export function searchKey(typed: string): string {
  return fold(typed).text;
}

function place(name: Folded, start: number, length: number): readonly [number, number] {
  return [name.at[start] ?? 0, (name.at[start + length - 1] ?? 0) + 1];
}

/** 0 the name starts with the text, 1 a later word does, 2 the code, 3 the region, null no match. */
function match(port: PortSummary, key: string): { group: number; typed: PortMatch['typed'] } | null {
  const name = fold(port.port);
  if (name.text.startsWith(key)) return { group: 0, typed: place(name, 0, key.length) };
  const later = name.text.indexOf(` ${key}`);
  if (later >= 0) return { group: 1, typed: place(name, later + 1, key.length) };
  // The country is the same in every code, so "lax" is as good as "uslax".
  const code = searchKey(port.locode ?? '');
  if (code.startsWith(key) || code.replace(/^us/, '').startsWith(key)) return { group: 2, typed: null };
  if (searchKey(port.region).startsWith(key)) return { group: 3, typed: null };
  return null;
}

/** Every port that fits the text: by name, by a later word, by code, by region, each group by name. */
export function matchPorts(ports: readonly PortSummary[], typed: string): PortMatch[] {
  const key = searchKey(typed);
  if (!key) return [];
  return ports
    .flatMap((port) => {
      const found = match(port, key);
      return found ? [{ port, ...found }] : [];
    })
    .sort((a, b) => a.group - b.group || a.port.port.localeCompare(b.port.port))
    .map(({ port, typed: part }) => ({ port, typed: part }));
}

/** The regions with their number of ports, the largest first. The API has no list of them. */
export function countRegions(ports: readonly PortSummary[]): RegionCount[] {
  const counts = new Map<string, number>();
  for (const { region } of ports) counts.set(region, (counts.get(region) ?? 0) + 1);
  return [...counts]
    .map(([region, count]) => ({ region, ports: count }))
    .sort((a, b) => b.ports - a.ports || a.region.localeCompare(b.region));
}
