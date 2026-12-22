import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { usePorts } from '../api/queries';
import { Icon } from './Icon';

function PortNames({ id }: { id: string }) {
  const ports = usePorts(true);
  return (
    <datalist id={id}>
      {(ports.data?.ports ?? []).map((p) => (
        <option key={p.slug} value={p.port} />
      ))}
    </datalist>
  );
}

/**
 * Goes to the page of the port that was typed. The API matches the name (or its code or a
 * common short name), and the port page says so when nothing matches.
 */
export function FindPort({ id }: { id: string }) {
  const [text, setText] = useState('');
  // The list of names is only asked for once somebody uses the field.
  const [used, setUsed] = useState(false);
  const navigate = useNavigate();
  const listId = useId();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = text.trim();
    if (!name) return;
    setText('');
    void navigate(`/ports/${encodeURIComponent(name)}`);
  };

  return (
    <form id={id} className="find-port" role="search" aria-label="Find a port" onSubmit={submit}>
      <Icon name="search" />
      <input
        type="search"
        aria-label="Port name"
        placeholder="Find a port"
        autoComplete="off"
        list={listId}
        value={text}
        onFocus={() => setUsed(true)}
        onChange={(e) => setText(e.target.value)}
      />
      {used ? <PortNames id={listId} /> : null}
    </form>
  );
}
