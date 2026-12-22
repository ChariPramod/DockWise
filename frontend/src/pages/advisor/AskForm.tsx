import { useCallback, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { Icon } from '../../components/Icon';
import { useDismiss } from '../../lib/useDismiss';
import { ExampleQuestions } from './Help';

/** The API takes no longer question. */
export const MAX_MESSAGE = 2000;
/** From here on the field says how many characters are left. */
const COUNT_LAST = 200;

interface AskFormProps {
  /** On a phone the field is a bar at the bottom of the screen, and Enter starts a new line. */
  phone: boolean;
  /** An answer is on its way. */
  waiting: boolean;
  /** The bar has a row that opens the example questions. */
  examples: boolean;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  onAsk: (question: string) => void;
}

/** The example questions during a conversation on a phone: they open upwards from the bar. */
function ExampleRow({ onAsk, waiting }: Pick<AskFormProps, 'onAsk' | 'waiting'>) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = useCallback((by: 'escape' | 'press') => {
    setOpen(false);
    if (by === 'escape') toggle.current?.focus();
  }, []);
  useDismiss(open, wrap, close);
  return (
    <div className="ask-examples" ref={wrap}>
      <div id={id} className="ask-examples-list" hidden={!open}>
        <ExampleQuestions
          waiting={waiting}
          onAsk={(question) => {
            setOpen(false);
            onAsk(question);
          }}
        />
      </div>
      <button ref={toggle} type="button" className="ask-examples-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Example questions
        <Icon name={open ? 'chevron-down' : 'chevron-up'} size={16} />
      </button>
    </div>
  );
}

/**
 * The question field. While an answer is on its way it can be read but not sent, and it keeps
 * the focus: a disabled field would lose it.
 */
export function AskForm({ phone, waiting, examples, fieldRef, onAsk }: AskFormProps) {
  const [draft, setDraft] = useState('');
  const id = useId();
  const hintId = useId();
  const usable = draft.trim() !== '' && !waiting;
  const left = MAX_MESSAGE - draft.length;
  const hint = left < COUNT_LAST ? `${left.toLocaleString('en-US')} characters left` : phone ? null : 'Enter sends, Shift and Enter starts a new line';

  // As high as its text, up to the limit in the style sheet.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [draft, phone, fieldRef]);

  const send = () => {
    if (!usable) return;
    onAsk(draft);
    setDraft('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter also ends a word that an input method is composing.
    if (phone || e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    send();
  };

  return (
    <form className={phone ? 'ask-bar' : 'ask-form'} aria-label="Ask the advisor" onSubmit={submit}>
      {examples ? <ExampleRow onAsk={onAsk} waiting={waiting} /> : null}
      <label htmlFor={id} className={phone ? 'visually-hidden' : 'field-label'}>
        Your question
      </label>
      <div className="ask-field" data-waiting={waiting || undefined}>
        <textarea
          id={id}
          ref={fieldRef}
          rows={1}
          value={draft}
          maxLength={MAX_MESSAGE}
          readOnly={waiting}
          aria-describedby={hint ? hintId : undefined}
          placeholder={phone ? 'Ask about a port or its queue' : 'For example: how many ships are waiting at Savannah?'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {hint ? (
          <p id={hintId} className="ask-hint">
            {hint}
          </p>
        ) : null}
        <button type="submit" className="ask-send" aria-disabled={!usable || undefined}>
          <Icon name="arrow-up" size={phone ? 18 : 16} />
          <span className="visually-hidden">Send</span>
        </button>
      </div>
      {phone ? null : <p className="field-hint">The conversation is kept for this browser tab only.</p>}
    </form>
  );
}
