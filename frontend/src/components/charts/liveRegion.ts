import { useEffect } from 'react';

/*
 * One polite live region for all charts of a page. It is there before it has anything to
 * say, because a region that appears together with its text is often not read.
 */
let region: HTMLElement | null = null;
let charts = 0;

function mount(): () => void {
  charts += 1;
  if (!region) {
    region = document.createElement('div');
    region.className = 'visually-hidden';
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    document.body.append(region);
  }
  return () => {
    charts -= 1;
    if (charts > 0) return;
    region?.remove();
    region = null;
  };
}

function say(text: string): void {
  if (region) region.textContent = text;
}

/** Keeps the live region on the page while a chart is, and returns the function that speaks. */
export function useLiveRegion(): (text: string) => void {
  useEffect(mount, []);
  return say;
}
