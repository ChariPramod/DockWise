import { useSyncExternalStore } from 'react';

/** One column: the phone layout of docs/DESIGN.md. */
export const PHONE = '(max-width: 767px)';

/**
 * Whether a media query holds, for parts whose order or markup differs by width. Where only
 * the look differs, use CSS.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}
