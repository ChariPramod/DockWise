import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useMeta } from '../api/queries';
import { PHONE, useMediaQuery } from '../lib/useMediaQuery';
import { FindInput, FindResults } from './find/FindBox';
import { FindDialog } from './find/FindDialog';
import { useFindPort } from './find/useFindPort';
import { Icon } from './Icon';

interface FindPortProps {
  /** The list opened. One thing is open at a time, so close the others. */
  onOpen: () => void;
}

/** The field with its list under it. */
function FindField({ disabled, onOpen }: FindPortProps & { disabled: boolean }) {
  const { key } = useLocation();
  const navigate = useNavigate();
  // Remembering the page it was opened on closes it as soon as another one is visited.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === key && !disabled;
  const search = useFindPort(open);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const show = () => {
    setOpenedOn(key);
    onOpen();
  };
  const choose = (target: string) => {
    search.setText('');
    setOpenedOn(null);
    void navigate(target);
  };
  const onEscape = (event: KeyboardEvent) => {
    if (open) setOpenedOn(null);
    else if (search.text) search.setText('');
    else return;
    event.preventDefault();
  };

  return (
    <div
      className="find-port"
      role="search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpenedOn(null);
      }}
    >
      <FindInput
        search={search}
        open={open}
        listId={listId}
        inputRef={input}
        onOpen={show}
        onEscape={onEscape}
        onChoose={choose}
        disabled={disabled}
      />
      {open ? (
        // A press in the panel must not take the focus from the field, which would close it.
        // eslint-disable-next-line jsx-a11y-x/no-static-element-interactions
        <div className="find-panel" onMouseDown={(event) => event.preventDefault()}>
          <FindResults
            search={search}
            listId={listId}
            onChoose={choose}
            onRetry={() => {
              search.retry();
              input.current?.focus();
            }}
          />
          {search.targets.length > 0 ? <p className="find-keys">Arrow keys move, Enter opens, Escape closes</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Leads to the page of a port, or to a region on the map. A field with a list from 768px on,
 * a button that opens a dialog below that. Off while the API gives nothing at all: there is
 * no list of ports then.
 */
export function FindPort({ onOpen }: FindPortProps) {
  const meta = useMeta();
  const phone = useMediaQuery(PHONE);
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const disabled = meta.isError && meta.data === undefined;

  return (
    <>
      {phone ? (
        <button
          ref={button}
          type="button"
          className="icon-button find-open"
          aria-haspopup="dialog"
          disabled={disabled}
          onClick={() => {
            setDialog(true);
            onOpen();
          }}
        >
          <Icon name="search" size={20} />
          <span className="visually-hidden">Find a port</span>
        </button>
      ) : (
        <FindField disabled={disabled} onOpen={onOpen} />
      )}
      {/* It stays when the phone is turned and the window gets wider. */}
      {dialog ? (
        <FindDialog
          onClosed={(target) => {
            setDialog(false);
            if (target) void navigate(target);
            else button.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}
