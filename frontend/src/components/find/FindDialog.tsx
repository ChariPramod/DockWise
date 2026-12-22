import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef } from 'react';
import { Icon } from '../Icon';
import { Wordmark } from '../Wordmark';
import { FindInput, FindResults } from './FindBox';
import { useFindPort } from './useFindPort';

interface FindDialogProps {
  /** It is closed. `target` is where the chosen row leads, or null when none was chosen. */
  onClosed: (target: string | null) => void;
}

/**
 * The search on a phone, over the whole screen. The browser keeps the focus inside, closes it
 * on Escape and makes the page behind it inert.
 *
 * It has an entry of its own in the browser's history, so that the back button closes it and
 * does not leave the page. The entry has the address and the state of the page's own, so for
 * the router nothing changes. However it is closed, that entry is left before `onClosed`.
 */
export function FindDialog({ onClosed }: FindDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const chosen = useRef<string | null>(null);
  const left = useRef(false);
  const listId = useId();
  const search = useFindPort(true);
  const closed = useEffectEvent(onClosed);

  // Before the browser paints, so that the phone still counts it as the reader's press and
  // opens its keyboard.
  useLayoutEffect(() => {
    if (dialog.current && !dialog.current.open) {
      // On the way back Chrome would scroll to the section in the address and focus it.
      window.history.scrollRestoration = 'manual';
      window.history.pushState(window.history.state, '');
      dialog.current.showModal();
    }
    input.current?.focus();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      left.current = true;
      // The browser moves the page right after this event.
      setTimeout(() => {
        window.history.scrollRestoration = 'auto';
        dialog.current?.close();
        closed(chosen.current);
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const choose = (target: string) => {
    chosen.current = target;
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      className="find-dialog"
      data-band="dark"
      aria-modal="true"
      aria-label="Find a port"
      onClose={() => {
        if (!left.current) window.history.back();
      }}
    >
      <div className="find-dialog-head">
        <Wordmark />
        <button type="button" className="icon-button" onClick={() => dialog.current?.close()}>
          <Icon name="close" size={20} />
          <span className="visually-hidden">Close</span>
        </button>
      </div>
      <div className="find-field" role="search">
        <FindInput search={search} open listId={listId} inputRef={input} onChoose={choose} />
        {search.text ? (
          <button
            type="button"
            className="icon-button"
            onClick={() => {
              search.setText('');
              input.current?.focus();
            }}
          >
            <Icon name="close" />
            <span className="visually-hidden">Clear</span>
          </button>
        ) : null}
      </div>
      <div className="find-results">
        <FindResults
          search={search}
          listId={listId}
          onChoose={choose}
          onRetry={() => {
            search.retry();
            input.current?.focus();
          }}
        />
      </div>
    </dialog>
  );
}
