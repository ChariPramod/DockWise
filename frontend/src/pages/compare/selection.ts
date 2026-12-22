import type { CompareResponse, CompareRow } from '../../api/types';

export const MAX_PORTS = 4;

/** The `ports` search parameter as a clean list: trimmed, de-duplicated, at most four. */
export function parseSelection(raw: string | null): string[] {
  const seen = new Set<string>();
  for (const part of (raw ?? '').split(',')) {
    const value = part.trim();
    if (value) seen.add(value);
  }
  return [...seen].slice(0, MAX_PORTS);
}

/** Whether a row is the port a selected entry names: by slug (what the picker puts in the URL), key, name or LOCODE. */
function isPortNamed(row: CompareRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  return [row.slug, row.key, row.port, row.locode].some((v) => typeof v === 'string' && v.toLowerCase() === q);
}

/**
 * Pair each selected entry with its row, by port, so that a row never shows under another
 * port's name, even while the rows on screen still answer the previous selection.
 *
 * Other names the API resolves (aliases such as "LA-LB") are paired by position, and only
 * when the rows answer exactly this selection (`sameSelection`): the API answers in the
 * order asked, leaving out the names it could not match (listed in not_found).
 */
export function pairRows(selected: readonly string[], data: CompareResponse, sameSelection = false): Map<string, CompareRow> {
  const out = new Map<string, CompareRow>();
  const taken = new Set<CompareRow>();
  for (const key of selected) {
    const row = data.ports.find((r) => !taken.has(r) && isPortNamed(r, key));
    if (row) {
      out.set(key, row);
      taken.add(row);
    }
  }
  if (!sameSelection) return out;
  const missing = new Set(data.not_found.map((m) => m.query));
  selected
    .filter((key) => !missing.has(key))
    .forEach((key, i) => {
      const row = data.ports[i];
      if (row && !out.has(key) && !taken.has(row)) {
        out.set(key, row);
        taken.add(row);
      }
    });
  return out;
}

/** A port on the page: the entry of the address, the slot that sets its colour and marker, its figures. */
export interface ComparedPort {
  key: string;
  slot: number;
  row: CompareRow;
}
