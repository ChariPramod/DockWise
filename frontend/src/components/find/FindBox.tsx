import type { KeyboardEvent, RefObject } from 'react';
import { MISSING_REASON } from '../../lib/display';
import { cx } from '../../lib/misc';
import { Icon } from '../Icon';
import { Num } from '../Num';
import { Loading } from '../States';
import { StatusBadge } from '../StatusBadge';
import type { PortMatch } from './matchPorts';
import { countPorts, countShown, type FindPortSearch, type FindView } from './useFindPort';

const LIST_FAILED = 'The list of ports could not be loaded.';

const optionId = (listId: string, index: number) => `${listId}-${index}`;

/** What a screen reader hears about the list, without leaving the field. */
function announcement(view: FindView): string {
  if (view.kind === 'ports') return countShown(view.matches.length, view.total);
  if (view.kind === 'failed') return LIST_FAILED;
  return view.kind === 'regions' && view.why === 'none' ? 'No port matches' : '';
}

interface FindInputProps {
  search: FindPortSearch;
  /** Whether the list is on screen. */
  open: boolean;
  listId: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onOpen?: () => void;
  /** Left out where the browser itself closes the list on Escape. */
  onEscape?: (event: KeyboardEvent) => void;
  onChoose: (target: string) => void;
  disabled?: boolean;
}

/** The field. The focus stays here all the time, the active row is only pointed at. */
export function FindInput({ search, open, listId, inputRef, onOpen, onEscape, onChoose, disabled }: FindInputProps) {
  const { active, targets } = search;
  const listed = open && targets.length > 0;

  const onKeyDown = (event: KeyboardEvent) => {
    // Enter and the arrows belong to the input method while it is composing a word.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) onOpen?.();
      if (!listed) return;
      const last = targets.length - 1;
      const next = event.key === 'ArrowDown' ? (active < last ? active + 1 : 0) : active > 0 ? active - 1 : last;
      search.setActive(next);
      document.getElementById(optionId(listId, next))?.scrollIntoView?.({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      const target = targets[active];
      if (open && target) onChoose(target);
    } else if (event.key === 'Escape') {
      onEscape?.(event);
    }
  };

  return (
    <>
      <Icon name="search" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="Find a port"
        aria-autocomplete="list"
        aria-expanded={listed}
        aria-controls={listed ? listId : undefined}
        aria-activedescendant={listed && active >= 0 ? optionId(listId, active) : undefined}
        placeholder="Find a port"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="go"
        disabled={disabled}
        value={search.text}
        onFocus={onOpen}
        onClick={onOpen}
        onChange={(event) => {
          search.setText(event.target.value);
          onOpen?.();
        }}
        onKeyDown={onKeyDown}
      />
      <span className="visually-hidden" role="status">
        {open ? announcement(search.view) : ''}
      </span>
    </>
  );
}

/** Words and commas that only a screen reader needs. */
const Said = ({ children }: { children: string }) => <span className="visually-hidden">{children}</span>;

/** Read out as "New Orleans, Gulf Coast, Normal, 17.4 ships waiting". */
function PortRow({ match: { port, typed } }: { match: PortMatch }) {
  const [from, to] = typed ?? [0, 0];
  return (
    <>
      <span className="find-port-text">
        <span className="find-name">
          {port.port.slice(0, from)}
          {typed ? <b>{port.port.slice(from, to)}</b> : null}
          {port.port.slice(to)}
        </span>
        <Said>, </Said>
        {port.locode ? (
          <span className="find-code" aria-hidden="true">
            {port.locode}
          </span>
        ) : null}
        <span className="find-facts">
          <span className="find-region">
            {port.region}
            <Said>, </Said>
          </span>
          <StatusBadge status={port.status} monitored={port.monitored} size="sm" />
          <Said>, </Said>
        </span>
      </span>
      <span className="find-figure">
        <Num waiting value={port.waiting} missing={MISSING_REASON.waiting} />
        {port.waiting === null ? null : <Said> ships waiting</Said>}
      </span>
    </>
  );
}

const REGION_TITLE = {
  empty: 'Type a port name or its code',
  asking: 'Looking for other names…',
  none: 'No port matches',
} as const;

interface FindResultsProps {
  search: FindPortSearch;
  listId: string;
  onChoose: (target: string) => void;
  onRetry: () => void;
}

/** What stands under the field: the matching ports, or the regions when there are none. */
export function FindResults({ search, listId, onChoose, onRetry }: FindResultsProps) {
  const { view, targets, active, setActive } = search;
  if (view.kind === 'loading') return <Loading label="Loading the ports" />;
  if (view.kind === 'failed') {
    return (
      <div className="find-note">
        <p className="find-title">{LIST_FAILED}</p>
        <button type="button" className="button button-outline" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }

  const row = (index: number) => ({
    id: optionId(listId, index),
    role: 'option' as const,
    'aria-selected': index === active,
    // The pointer moves the one highlight. A list that appears under a still pointer does not.
    onPointerMove: () => {
      if (index !== active) setActive(index);
    },
    onClick: () => onChoose(targets[index] ?? '/'),
  });

  if (view.kind === 'ports') {
    return (
      <>
        <p className="find-count">
          <span>{countShown(view.matches.length, view.total)}</span>
          <span>Ships waiting</span>
        </p>
        <ul className="find-list" role="listbox" id={listId} aria-label="Ports">
          {view.matches.map((match, i) => (
            <li key={match.port.slug} className="find-row" {...row(i)}>
              <PortRow match={match} />
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <>
      <div className="find-note">
        <p className="find-title">{REGION_TITLE[view.why]}</p>
        <p>
          {view.why === 'empty'
            ? 'Or look through a region.'
            : `DockWise covers ${view.covered} US ports. Look through a region instead.`}
        </p>
      </div>
      <ul className={cx('find-list', 'find-regions')} role="listbox" id={listId} aria-label="Regions">
        {view.regions.map(({ region, ports }, i) => (
          <li key={region} className="find-row" {...row(i)}>
            <span className="find-name">
              {region}
              <Said>, </Said>
            </span>
            <span className="find-region-count">
              {countPorts(ports)}
              <Icon name="arrow-right" size={14} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
