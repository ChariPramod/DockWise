import { Suspense, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { DataDateBanner } from './DataDateBanner';
import { ErrorBoundary } from './ErrorBoundary';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { Loading } from './States';

/** Move focus to the main region after client-side navigation, as a page load would. */
function useFocusOnNavigate() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.getElementById('main')?.focus({ preventScroll: false });
  }, [pathname]);
}

/** How long a link to a section holds on to it while the page and its figures load. */
const SECTION_HOLD_MS = 10_000;

/** What a reader does to move on: from then on the page must not jump back. */
const READER_MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Follow a link such as /methods#validation. The section may not be there yet, and once it
 * is, figures that arrive above it push it down. So go there again after each change, until
 * the reader moves or the time is up.
 */
function useScrollToSection() {
  const { hash, key } = useLocation();
  useEffect(() => {
    const id = hash.slice(1);
    if (!id) return;
    let arrived = false;
    const go = () => {
      const target = document.getElementById(id);
      if (!target) return;
      target.scrollIntoView?.({ block: 'start' });
      if (!arrived) target.focus({ preventScroll: true });
      arrived = true;
    };
    const observer = new MutationObserver(go);
    const stop = () => observer.disconnect();
    go();
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = setTimeout(stop, SECTION_HOLD_MS);
    READER_MOVES.forEach((type) => window.addEventListener(type, stop, { passive: true }));
    return () => {
      stop();
      clearTimeout(timer);
      READER_MOVES.forEach((type) => window.removeEventListener(type, stop));
    };
  }, [hash, key]);
}

export function Layout() {
  const location = useLocation();
  useFocusOnNavigate();
  useScrollToSection();
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <DataDateBanner />
      <main id="main" className="main" tabIndex={-1}>
        <ErrorBoundary label="This page" resetKey={location.pathname}>
          <Suspense fallback={<Loading label="Loading page" />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <SiteFooter />
    </>
  );
}
