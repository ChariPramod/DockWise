import { useEffect, type RefObject } from 'react';

/** Escape and a press outside `inside` close what is open. `onEscape` can also move the focus. */
export function useDismiss(open: boolean, inside: RefObject<HTMLElement | null>, onClose: (by: 'escape' | 'press') => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose('escape');
    };
    const onClick = ({ target }: MouseEvent) => {
      if (target instanceof Node && !inside.current?.contains(target)) onClose('press');
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [open, inside, onClose]);
}
