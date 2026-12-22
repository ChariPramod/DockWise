import { useEffect, useId, useRef } from 'react';
import type { usePorts } from '../../api/queries';
import { Icon } from '../../components/Icon';
import { ErrorState } from '../../components/States';
import { PortKey } from './PortKey';
import { MAX_PORTS } from './selection';

export interface PickedPort {
  key: string;
  slot: number;
  name: string;
  region: string | null;
}

interface PortPickerProps {
  picked: readonly PickedPort[];
  /** The monitored ports. */
  ports: ReturnType<typeof usePorts>;
  onAdd: (key: string) => void;
  onRemove: (key: string) => void;
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four'];

/** "Room for two more, from the other 74 monitored ports". */
function roomFor(chosen: number, others: number): string {
  const free = MAX_PORTS - chosen;
  if (chosen === 0) return `Room for ${NUMBERS[free]}, from the ${others} monitored ports`;
  // With three ports the place that is left is too narrow for the long sentence.
  return free === 1 ? 'Room for one more' : `Room for ${NUMBERS[free]} more, from the other ${others} monitored ports`;
}

/** The chosen ports, each with its colour and marker, and the place where the next one is added. */
export function PortPicker({ picked, ports, onAdd, onRemove }: PortPickerProps) {
  const headingId = useId();
  const roomId = useId();
  const slots = useRef<HTMLDivElement>(null);
  /** Where the focus goes once the pressed control has left the page: a position among the remove buttons. */
  const focusNext = useRef<number | null>(null);

  useEffect(() => {
    const at = focusNext.current;
    focusNext.current = null;
    if (at === null) return;
    const buttons = slots.current?.querySelectorAll('button') ?? [];
    (buttons[at] ?? slots.current?.querySelector('select') ?? buttons[buttons.length - 1])?.focus();
  }, [picked.length]);

  const { data } = ports;
  const chosen = new Set(picked.map((port) => port.key));
  const options = (data?.ports ?? []).filter((port) => !chosen.has(port.slug));
  const full = picked.length >= MAX_PORTS;

  return (
    <section className="compare-picker split" aria-labelledby={headingId}>
      <div className="split-side compare-picker-head">
        <h2 id={headingId}>Ports to compare</h2>
        <p aria-live="polite">
          {picked.length} of {MAX_PORTS} selected
        </p>
      </div>
      <div className="split-main" ref={slots}>
        <div className="port-slots">
          {picked.length ? (
            <ul aria-label="Selected ports" className="port-slots-chosen">
              {picked.map((port, i) => (
                <li key={port.key} className="port-slot">
                  <PortKey slot={port.slot} />
                  <span className="port-slot-name">{port.name}</span>
                  <span className="port-slot-region">{port.region}</span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${port.name}`}
                    onClick={() => {
                      focusNext.current = i;
                      onRemove(port.key);
                    }}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {full ? null : (
            <div className="port-slot-add">
              <Icon name="plus" size={18} />
              <span className="port-slot-words">
                <span className="port-slot-title" aria-hidden="true">
                  Add a port
                </span>
                <span id={roomId}>{data ? roomFor(picked.length, options.length) : ports.isError ? 'The list of ports is missing' : 'Loading the ports…'}</span>
              </span>
              <Icon name="chevron-down" size={16} />
              {/* It lies over the whole slot and has no look of its own. */}
              <select
                aria-label="Add a port"
                aria-describedby={roomId}
                value=""
                disabled={!data}
                onChange={(event) => {
                  // The place to add one goes away with the fourth port.
                  if (picked.length === MAX_PORTS - 1) focusNext.current = picked.length;
                  onAdd(event.target.value);
                }}
              >
                <option value="">Choose a monitored port</option>
                {options.map((port) => (
                  <option key={port.slug} value={port.slug}>
                    {port.port} ({port.region})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {ports.isError && !data ? (
          <ErrorState error={ports.error} title="The list of ports could not be loaded" onRetry={() => void ports.refetch()} />
        ) : null}
      </div>
    </section>
  );
}
