import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// The live contract test runs in the node environment, where there is no window.
const hasWindow = typeof window !== 'undefined';

afterEach(() => {
  cleanup();
  if (hasWindow) window.sessionStorage.clear();
});

// jsdom has no layout engine. Recharts' ResponsiveContainer needs ResizeObserver, and
// some components ask matchMedia; both get inert stand-ins.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
if (hasWindow && !('ResizeObserver' in globalThis)) {
  Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true, configurable: true });
}
if (hasWindow && typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}
