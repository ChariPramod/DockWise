import { useEffect } from 'react';

/** Link for a repository docs path from /explain, when VITE_DOCS_BASE is set to an http(s) URL. */
export function docsHref(path: string, base: string | undefined = import.meta.env.VITE_DOCS_BASE): string | null {
  const root = base?.trim();
  if (!root || !/^https?:\/\//i.test(root) || !path) return null;
  return `${root.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = title ? `${title} · DockWise` : 'DockWise · US port queues';
  }, [title]);
}

/**
 * Colour slots that follow the entity, not its position: ports keep the slot they were
 * given (`pinned`) and new ones take the lowest free slot, so removing one port never
 * repaints the others.
 */
export function resolveSlots(keys: readonly string[], pinned: Readonly<Record<string, number>>, size = 4): Record<string, number> {
  const out: Record<string, number> = {};
  const used = new Set<number>();
  for (const key of keys) {
    const slot = pinned[key];
    if (slot !== undefined && slot < size && !used.has(slot)) {
      out[key] = slot;
      used.add(slot);
    }
  }
  for (const key of keys) {
    if (out[key] !== undefined) continue;
    let slot = 0;
    while (used.has(slot)) slot += 1;
    out[key] = slot;
    used.add(slot);
  }
  return out;
}

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
