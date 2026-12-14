import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { isRecord } from '../api/client';
import { describeError } from '../api/errors';
import { useAdvisorChat, useMeta } from '../api/queries';
import type { AdvisorAnswer, AdvisorToolCall, Grounding } from '../api/types';
import { DateText } from '../components/Num';
import { Callout } from '../components/States';
import { loadSessionId, loadTranscript, newSessionId, resetSession, saveTranscript } from '../lib/session';
import { usePageTitle } from '../lib/misc';

export const EXAMPLE_QUESTIONS = [
  'How many ships are waiting at Savannah?',
  'Will the queue at Houston grow next week?',
  'How long would a 300 m container ship wait at LA/LB?',
  'Compare Charleston and Savannah.',
  'Which Gulf Coast ports are busiest?',
  'How do you decide a ship is waiting?',
] as const;

const MAX_MESSAGE = 2000;

export interface Turn {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  /** The advisor's full answer (assistant turns). */
  answer?: AdvisorAnswer;
  /** The question to send again (error turns). */
  retry?: string;
}

function isAnswer(value: unknown): value is AdvisorAnswer {
  return (
    isRecord(value) &&
    typeof value.answer === 'string' &&
    typeof value.provider === 'string' &&
    isRecord(value.grounding) &&
    Array.isArray(value.tool_calls)
  );
}

export function isTurn(value: unknown): value is Turn {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || typeof value.text !== 'string') return false;
  if (value.role !== 'user' && value.role !== 'assistant' && value.role !== 'error') return false;
  if (value.answer !== undefined && !isAnswer(value.answer)) return false;
  return value.retry === undefined || typeof value.retry === 'string';
}

/** What the grounding check found, in words. */
export function groundingSummary(g: Grounding): { tone: 'ok' | 'warning' | 'neutral'; label: string; detail: string } {
  if (!g.grounded || g.ungrounded.length > 0) {
    const n = g.ungrounded.length;
    return {
      tone: 'warning',
      label: n === 1 ? '1 number not found in the data' : `${n} numbers not found in the data`,
      detail: `Check these against the port pages before relying on them: ${g.ungrounded.join(', ')}.`,
    };
  }
  if (g.numbers_checked === 0) {
    return { tone: 'neutral', label: 'No figures to check', detail: 'The answer quotes no numbers from the data.' };
  }
  return {
    tone: 'ok',
    label: g.numbers_checked === 1 ? '1 number checked, matches the data' : `${g.numbers_checked} numbers checked, all match the data`,
    detail: 'Every number in the answer was found in the figures the advisor looked up.',
  };
}

function GroundingBadge({ grounding }: { grounding: Grounding }) {
  const s = groundingSummary(grounding);
  const glyph = { ok: '✓', warning: '!', neutral: 'i' }[s.tone];
  return (
    <span className={`grounding grounding-${s.tone}`} title={s.detail}>
      <span className="grounding-glyph" aria-hidden="true">
        {glyph}
      </span>
      <span>
        <span className="visually-hidden">Grounding check: </span>
        {s.label}
      </span>
    </span>
  );
}

function ToolCalls({ calls }: { calls: AdvisorToolCall[] }) {
  if (calls.length === 0) return <p className="muted small">No data was looked up for this answer.</p>;
  return (
    <details className="tool-calls">
      <summary>Data lookups ({calls.length})</summary>
      <ol>
        {calls.map((call, i) => (
          <li key={i}>
            <code>{call.name ?? 'unknown tool'}</code>
            {call.args && Object.keys(call.args).length ? <code className="tool-args">{JSON.stringify(call.args)}</code> : null}
            <span className={call.ok === false ? 'tool-status tool-failed' : 'tool-status'}>
              {call.ok === true ? 'worked' : call.ok === false ? 'failed' : 'result not reported'}
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}

function AnswerTurn({ answer }: { answer: AdvisorAnswer }) {
  const summary = groundingSummary(answer.grounding);
  return (
    <>
      {answer.fallback_used ? (
        <Callout title="The language model was not used for this answer" tone="warning">
          <p>
            The built-in offline advisor answered instead
            {answer.fallback_reason ? ` (${answer.fallback_reason})` : ''}. It reads the same data but phrases answers from templates.
          </p>
        </Callout>
      ) : null}
      <div className="answer-text">{answer.answer}</div>
      <dl className="answer-meta">
        <div>
          <dt>Check</dt>
          <dd>
            <GroundingBadge grounding={answer.grounding} />
          </dd>
        </div>
        <div>
          <dt>Data date</dt>
          <dd>{answer.as_of ? <DateText iso={answer.as_of} /> : <span className="muted">no figures looked up</span>}</dd>
        </div>
        <div>
          <dt>Provider</dt>
          <dd>
            <code>{answer.provider}</code>
          </dd>
        </div>
      </dl>
      {summary.tone === 'warning' ? <p className="grounding-detail">{summary.detail}</p> : null}
      <ToolCalls calls={answer.tool_calls} />
    </>
  );
}

export default function AdvisorPage() {
  usePageTitle('Advisor');
  const meta = useMeta();
  const chat = useAdvisorChat();
  const [sessionId, setSessionId] = useState(loadSessionId);
  const [turns, setTurns] = useState<Turn[]>(() => loadTranscript(isTurn));
  const [draft, setDraft] = useState('');
  const sessionRef = useRef(sessionId);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const hintId = useId();

  useEffect(() => saveTranscript(turns), [turns]);
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [turns.length, chat.isPending]);

  const ask = (message: string, opts: { appendQuestion: boolean }) => {
    const text = message.trim().slice(0, MAX_MESSAGE);
    if (!text || chat.isPending) return;
    const sid = sessionRef.current;
    if (opts.appendQuestion) setTurns((prev) => [...prev, { id: newSessionId(), role: 'user', text }]);
    chat.mutate(
      { message: text, sessionId: sid },
      {
        onSuccess: (answer) => {
          if (sessionRef.current !== sid) return; // a new chat started meanwhile
          setTurns((prev) => [...prev, { id: newSessionId(), role: 'assistant', text: answer.answer, answer }]);
        },
        onError: (error) => {
          if (sessionRef.current !== sid) return;
          const info = describeError(error);
          setTurns((prev) => [...prev, { id: newSessionId(), role: 'error', text: `${info.title}. ${info.message}`, retry: text }]);
        },
      },
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || chat.isPending) return;
    ask(draft, { appendQuestion: true });
    setDraft('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };

  const newChat = () => {
    const id = resetSession();
    sessionRef.current = id;
    chat.reset();
    setSessionId(id);
    setTurns([]);
    setDraft('');
    inputRef.current?.focus();
  };

  const askExample = (question: string) => {
    ask(question, { appendQuestion: true });
    inputRef.current?.focus();
  };

  return (
    <>
      <header className="page-head">
        <h1>Advisor</h1>
        <p className="lede">
          Ask about ship queues, berths and waiting times at US ports. Answers use the same published figures as the rest of this
          site
          {meta.data ? (
            <>
              {' '}
              (data date <DateText iso={meta.data.as_of} />)
            </>
          ) : null}
          , and every number in an answer is checked against them.
        </p>
      </header>

      <section className="panel advisor" aria-labelledby="advisor-heading">
        <header className="panel-header">
          <div className="panel-heading">
            <h2 id="advisor-heading">Conversation</h2>
          </div>
          <div className="panel-actions">
            <button type="button" className="button button-secondary" onClick={newChat} disabled={turns.length === 0 && !chat.isPending}>
              New chat
            </button>
          </div>
        </header>

        <div className="transcript" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation with the advisor">
          {turns.length === 0 && !chat.isPending ? (
            <p className="muted">No questions yet. Type one below or start from an example.</p>
          ) : null}
          <ol className="turns">
            {turns.map((turn, i) => (
              <li key={turn.id} className={`turn turn-${turn.role}`}>
                <p className="turn-role">{turn.role === 'user' ? 'You' : turn.role === 'assistant' ? 'Advisor' : 'Not answered'}</p>
                {turn.role === 'assistant' && turn.answer ? (
                  <AnswerTurn answer={turn.answer} />
                ) : turn.role === 'error' ? (
                  <div className="state state-error" role="alert">
                    <span className="state-glyph state-glyph-error" aria-hidden="true">
                      !
                    </span>
                    <div className="state-body">
                      <p className="state-title">
                        <span className="visually-hidden">Error: </span>
                        The advisor could not answer
                      </p>
                      <p>{turn.text}</p>
                      {turn.retry && i === turns.length - 1 ? (
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() => ask(turn.retry ?? '', { appendQuestion: false })}
                          disabled={chat.isPending}
                        >
                          Try again
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <div className="turn-text">{turn.text}</div>
                )}
              </li>
            ))}
          </ol>
          {chat.isPending ? (
            <div className="state state-loading" role="status">
              <span className="spinner" aria-hidden="true" />
              <span>The advisor is looking this up…</span>
            </div>
          ) : null}
          <div ref={endRef} />
        </div>

        <form className="ask-form" onSubmit={submit}>
          <label htmlFor={inputId} className="field-label">
            Your question
          </label>
          <textarea
            id={inputId}
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            rows={3}
            maxLength={MAX_MESSAGE}
            aria-describedby={hintId}
            placeholder="For example: how many ships are waiting at Savannah?"
          />
          <div className="ask-row">
            <p id={hintId} className="field-hint">
              Enter sends, Shift+Enter starts a new line.
              {draft.length > MAX_MESSAGE - 200 ? ` ${MAX_MESSAGE - draft.length} characters left.` : ''}
            </p>
            <button type="submit" className="button" disabled={chat.isPending || !draft.trim()}>
              {chat.isPending ? 'Answering…' : 'Ask'}
            </button>
          </div>
        </form>
      </section>

      <section className="panel" aria-labelledby="examples-heading">
        <h2 id="examples-heading">Example questions</h2>
        <ul className="example-list">
          {EXAMPLE_QUESTIONS.map((q) => (
            <li key={q}>
              <button type="button" className="example" onClick={() => askExample(q)} disabled={chat.isPending}>
                {q}
              </button>
            </li>
          ))}
        </ul>
        <p className="muted small">
          The advisor only covers US port queues and how these figures are made. Conversation id <code>{sessionId.slice(0, 8)}</code>,
          kept for this browser tab only.
        </p>
      </section>
    </>
  );
}
