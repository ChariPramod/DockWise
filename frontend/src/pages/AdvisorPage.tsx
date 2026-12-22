import { useEffect, useRef } from 'react';
import { useAdvisorChat, usePorts } from '../api/queries';
import { Band } from '../components/Band';
import { Fold } from '../components/Fold';
import { PageHead, SectionHeading } from '../components/Headings';
import { Outage, useOutage } from '../components/Outage';
import { PageDate } from '../components/PageDate';
import { ErrorNotice, Loading } from '../components/States';
import { usePageTitle } from '../lib/misc';
import { PHONE, useMediaQuery } from '../lib/useMediaQuery';
import { Answer } from './advisor/Answer';
import { AskForm, MAX_MESSAGE } from './advisor/AskForm';
import { ExampleQuestions, HowChecked, SCOPE } from './advisor/Help';
import { advisorChat, chatHandlers, useConversation } from './advisorChat';

export default function AdvisorPage() {
  usePageTitle('Advisor');
  const phone = useMediaQuery(PHONE);
  const outage = useOutage();
  // Only for the names of the ports in the source line, which come as registry keys.
  const ports = usePorts(false).data?.ports ?? [];
  // The conversation lives outside the page and the answer is added by the mutation's own
  // callbacks, so both survive leaving the page while a question is being answered.
  const chat = useAdvisorChat(chatHandlers);
  const { sessionId, turns, pendingSession } = useConversation();
  const waiting = pendingSession === sessionId;
  const started = turns.length > 0 || waiting;
  const question = useRef<HTMLLIElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const lastQuestion = turns.findLastIndex((t) => t.role === 'user');

  // The reader goes on from the top of the last question, also when its answer is long. An
  // answer moves the page only when the question is still in view.
  const seen = useRef({ question: lastQuestion, turns: turns.length });
  useEffect(() => {
    const before = seen.current;
    seen.current = { question: lastQuestion, turns: turns.length };
    const element = question.current;
    if (!element || turns.length <= before.turns) return;
    const { top, bottom } = element.getBoundingClientRect();
    if (lastQuestion !== before.question || (bottom > 0 && top < window.innerHeight)) element.scrollIntoView?.({ block: 'start' });
    // What was pressed may be gone, such as an example or "Try again".
    if (document.activeElement === document.body) element.focus({ preventScroll: true });
  }, [lastQuestion, turns.length]);

  const ask = (message: string, { again = false } = {}) => {
    const text = message.trim().slice(0, MAX_MESSAGE);
    if (!text || waiting) return;
    const sid = advisorChat.asked(text, !again);
    chat.mutate({ message: text, sessionId: sid });
  };
  const askExample = (text: string) => {
    ask(text);
    // Not on a phone, where it would open the keyboard over the answer.
    if (!phone) field.current?.focus({ preventScroll: true });
  };
  const newChat = () => {
    advisorChat.newChat(); // an answer still on its way to the old conversation is dropped
    if (!phone) field.current?.focus();
  };

  const messages = (
    <div className="messages" role="log" aria-label="Conversation with the advisor">
      {started ? null : <p className="muted">No questions yet. Type one below or start from an example.</p>}
      <ol className="turns">
        {turns.map((turn, i) => (
          <li
            key={turn.id}
            ref={i === lastQuestion ? question : undefined}
            tabIndex={i === lastQuestion ? -1 : undefined}
            className={`turn turn-${turn.role}`}
          >
            {turn.role === 'user' ? (
              <>
                <span className="visually-hidden">You asked: </span>
                {turn.text}
              </>
            ) : turn.role === 'assistant' && turn.answer ? (
              <Answer answer={turn.answer} ports={ports} />
            ) : (
              <ErrorNotice
                title="The advisor could not answer"
                onRetry={turn.retry && i === turns.length - 1 && !waiting ? () => ask(turn.retry ?? '', { again: true }) : undefined}
              >
                <p>{turn.text}</p>
              </ErrorNotice>
            )}
          </li>
        ))}
      </ol>
      {waiting ? <Loading label="The advisor is looking this up" /> : null}
    </div>
  );
  const newChatButton = (
    <button type="button" className="button button-outline" onClick={newChat} disabled={!started}>
      New chat
    </button>
  );
  const head = (
    <PageHead
      title="Advisor"
      lede="Ask about ship queues, berths and waiting times at US ports. The numbers in an answer are checked against the data."
      aside={<PageDate />}
    />
  );

  if (outage) {
    return (
      <>
        {head}
        <Outage outage={outage} />
      </>
    );
  }
  if (phone) {
    return (
      <>
        {head}
        <Band space="none" className="advisor">
          {started ? (
            <section className="advisor-talk" aria-labelledby="conversation-title">
              <div className="advisor-head">
                <SectionHeading id="conversation-title">Conversation</SectionHeading>
                {newChatButton}
                <p className="muted small">The conversation is kept for this browser tab only.</p>
              </div>
              {messages}
            </section>
          ) : (
            <section className="advisor-first" aria-labelledby="examples-title">
              <SectionHeading id="examples-title">Example questions</SectionHeading>
              <ExampleQuestions onAsk={askExample} waiting={waiting} />
              <p className="muted">{SCOPE}</p>
            </section>
          )}
          <Fold label="How answers are checked">
            <HowChecked />
          </Fold>
        </Band>
        {/* Sticks to the bottom of the screen until the footer comes: it has to be the last thing on the page. */}
        <AskForm phone waiting={waiting} examples={started} fieldRef={field} onAsk={ask} />
      </>
    );
  }
  return (
    <>
      {head}
      <Band space="none" className="advisor">
        <section className="advisor-talk" aria-labelledby="conversation-title">
          <div className="advisor-head">
            <SectionHeading id="conversation-title">Conversation</SectionHeading>
            {newChatButton}
          </div>
          {messages}
          <AskForm phone={false} waiting={waiting} examples={false} fieldRef={field} onAsk={ask} />
        </section>
        <div className="advisor-help">
          <section aria-labelledby="examples-title">
            <SectionHeading id="examples-title" size="lead">
              Example questions
            </SectionHeading>
            <ExampleQuestions onAsk={askExample} waiting={waiting} />
            <p className="muted small">{SCOPE}</p>
          </section>
          <section aria-labelledby="how-checked-title">
            <SectionHeading id="how-checked-title" size="lead">
              How answers are checked
            </SectionHeading>
            <HowChecked />
          </section>
        </div>
      </Band>
    </>
  );
}
