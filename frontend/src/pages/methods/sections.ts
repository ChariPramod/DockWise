import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { METHOD_SECTIONS } from '../../lib/site';

export const SNAPSHOT = 'snapshot';
export const SOURCES = 'sources';

/** The sections in the order of the page. Their names are also the titles. */
export const SECTIONS: readonly { id: string; name: string }[] = [
  { id: SNAPSHOT, name: 'This snapshot' },
  { id: METHOD_SECTIONS.waiting, name: 'When a ship is waiting' },
  { id: METHOD_SECTIONS.validation, name: 'Validation' },
  { id: METHOD_SECTIONS.models, name: 'Models and their limits' },
  { id: SOURCES, name: 'Sources' },
  { id: METHOD_SECTIONS.limitations, name: 'Known limitations' },
];

export const titleId = (id: string) => `${id}-title`;

const FIRST = SECTIONS[0]?.id ?? '';

/**
 * The last section whose title has passed the top quarter of the window. The last sections are
 * short, so their titles may never get that far: at the end of the page it is the one that was
 * asked for, if its title is in sight, or the last one.
 */
function sectionInView(asked: string): string {
  const passed = window.innerHeight / 4;
  const titles = SECTIONS.map(({ id }) => ({ id, top: document.getElementById(titleId(id))?.getBoundingClientRect().top ?? Infinity }));
  const { scrollHeight } = document.documentElement;
  if (window.scrollY > 0 && scrollHeight - window.innerHeight - window.scrollY < 2) {
    const inSight = titles.filter(({ top }) => top >= 0 && top < window.innerHeight);
    return (inSight.find(({ id }) => id === asked) ?? inSight.at(-1) ?? titles.at(-1))?.id ?? FIRST;
  }
  return titles.findLast(({ top }) => top <= passed)?.id ?? FIRST;
}

/** The section that is being read, as the page scrolls and as figures arrive. */
export function useCurrentSection(): string {
  const { hash } = useLocation();
  const [current, setCurrent] = useState(FIRST);
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        setCurrent(sectionInView(hash.slice(1)));
      });
    };
    look();
    const grown = new ResizeObserver(look);
    grown.observe(document.body);
    window.addEventListener('scroll', look, { passive: true });
    window.addEventListener('resize', look);
    return () => {
      cancelAnimationFrame(frame);
      grown.disconnect();
      window.removeEventListener('scroll', look);
      window.removeEventListener('resize', look);
    };
  }, [hash]);
  return current;
}
