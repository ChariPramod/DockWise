import { Icon } from '../../components/Icon';

export const EXAMPLE_QUESTIONS = [
  'How many ships are waiting at Savannah?',
  'Will the queue at Houston grow next week?',
  'How long would a 300 m container ship wait at LA/LB?',
  'Compare Charleston and Savannah.',
  'Which Gulf Coast ports are busiest?',
  'How do you decide a ship is waiting?',
] as const;

export const SCOPE = 'The advisor only covers US port queues and how these figures are made.';

interface ExampleQuestionsProps {
  onAsk: (question: string) => void;
  /** An answer is on its way. */
  waiting: boolean;
}

export function ExampleQuestions({ onAsk, waiting }: ExampleQuestionsProps) {
  return (
    <ul className="example-list">
      {EXAMPLE_QUESTIONS.map((question) => (
        <li key={question}>
          <button type="button" className="example" aria-disabled={waiting || undefined} onClick={() => (waiting ? undefined : onAsk(question))}>
            {question}
            <Icon name="arrow-right" size={15} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** What the number check (src/dockwise/advisor/grounding.py) covers, and what it does not. */
export function HowChecked() {
  return (
    <dl className="how-checked">
      <div>
        <dt>Numbers are looked up.</dt>
        <dd>
          A number in an answer must match a figure in the data or in the method notes, or come from your question. Dates, and text
          repeated word for word from the data, are not counted.
        </dd>
      </div>
      <div>
        <dt>Then the answer is checked.</dt>
        <dd>The result stands under the answer. A number that is not found in the data is listed there.</dd>
      </div>
      <div>
        <dt>Words can still be wrong.</dt>
        <dd>
          The check covers numbers, not words, and not which port a number belongs to. The port pages show the same figures in full.
        </dd>
      </div>
    </dl>
  );
}
