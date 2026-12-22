import type { ReactNode } from 'react';
import type { AdvisorAnswer, PortSummary } from '../../api/types';
import { Icon } from '../../components/Icon';
import { DataDate } from '../../components/Num';
import { checkResult, sourceLine } from './answerCheck';

/** What a line must not break inside: "2026-09-30", "36 h". */
const HELD = /(\d{4}-\d{2}-\d{2}|\d[\d.,]* h\b)/;

const held = (line: string): ReactNode =>
  line.split(HELD).map((part, i) =>
    i % 2 ? (
      <span key={i} className="answer-held">
        {part}
      </span>
    ) : (
      part
    ),
  );

/**
 * The words of the API: plain text, never read as HTML or Markdown. Only lines that start
 * with "- ", one for each port in a comparison, are set as the list they are.
 */
function AnswerText({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split('\n')) {
    const list = line.startsWith('- ');
    const words = list ? line.slice(2) : line;
    const last = blocks.at(-1);
    if (last?.list === list) last.lines.push(words);
    else blocks.push({ list, lines: [words] });
  }
  return (
    <div className="answer-text">
      {blocks.map(({ list, lines }, i) =>
        list ? (
          <ul key={i}>
            {lines.map((line, n) => (
              <li key={n}>{held(line)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{held(lines.join('\n'))}</p>
        ),
      )}
    </div>
  );
}

/** An answer as the API wrote it, and under it what was checked and where the figures come from. */
export function Answer({ answer, ports }: { answer: AdvisorAnswer; ports: readonly PortSummary[] }) {
  const check = checkResult(answer);
  const source = sourceLine(answer, ports);
  return (
    <div className="answer">
      <AnswerText text={answer.answer} />
      <div className="answer-check">
        <p className="check-line">
          {check.icon ? <Icon name={check.icon} size={15} /> : null}
          <span>{check.label}</span>
        </p>
        {check.advice ? <p className="check-advice">{check.advice}</p> : null}
        {answer.fallback_used ? (
          <p className="muted">
            The language model was not used for this answer{answer.fallback_reason ? ` (${answer.fallback_reason})` : ''}. It is written in
            fixed sentences, from the same data.
          </p>
        ) : null}
        {answer.as_of || source ? (
          <div className="answer-source">
            {answer.as_of ? <DataDate date={answer.as_of} /> : null}
            {source ? <p className="muted">{source}</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
