import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { advisorAnswer, meta } from '../test/fixtures';
import { jsonResponse, mockApi } from '../test/http';
import { renderPage } from '../test/render';
import AdvisorPage, { groundingSummary, isTurn } from './AdvisorPage';

const SESSION_KEY = 'dockwise.advisor.session';

describe('AdvisorPage', () => {
  it('sends the question with a stored session id and shows provider, grounding and data date', async () => {
    const fetchMock = mockApi({ '/meta': meta, '/advisor/chat': advisorAnswer });
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);

    const sessionId = window.sessionStorage.getItem(SESSION_KEY);
    expect(sessionId).toMatch(/^[0-9a-f-]{36}$/);

    await user.type(screen.getByLabelText('Your question'), 'How many ships are waiting at Savannah?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    const log = screen.getByRole('log');
    expect(await within(log).findByText(advisorAnswer.answer)).toBeInTheDocument();
    expect(within(log).getByText('How many ships are waiting at Savannah?')).toBeInTheDocument();
    expect(within(log).getByText('offline')).toBeInTheDocument();
    expect(within(log).getByText('1 number checked, matches the data')).toBeInTheDocument();
    expect(within(log).getByText('Mar 18, 2025')).toBeInTheDocument();
    expect(within(log).getByText('Data lookups (1)')).toBeInTheDocument();

    const chatCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/advisor/chat'));
    expect(JSON.parse(String(chatCall?.[1]?.body))).toEqual({
      message: 'How many ships are waiting at Savannah?',
      session_id: sessionId,
    });
  });

  it('warns clearly when the language model was not used, and lists unsupported numbers', async () => {
    mockApi({
      '/meta': meta,
      '/advisor/chat': {
        ...advisorAnswer,
        provider: 'offline (fallback from anthropic: rate limited)',
        fallback_used: true,
        fallback_reason: 'rate limited',
        grounding: { numbers_checked: 3, ungrounded: ['42.0'], grounded: false },
      },
    });
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);
    await user.click(screen.getByRole('button', { name: 'Compare Charleston and Savannah.' }));

    const warning = await screen.findByRole('complementary', { name: 'The language model was not used for this answer' });
    expect(warning).toHaveTextContent('rate limited');
    expect(screen.getByText('1 number not found in the data')).toBeInTheDocument();
    expect(screen.getByText(/Check these against the port pages before relying on them: 42\.0/)).toBeInTheDocument();
  });

  it('shows a failed request as an error with a retry, never as an answer', async () => {
    let calls = 0;
    mockApi({
      '/meta': meta,
      '/advisor/chat': () => {
        calls += 1;
        return calls === 1 ? jsonResponse({ detail: 'no serving snapshot' }, 503) : jsonResponse(advisorAnswer);
      },
    });
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);
    await user.type(screen.getByLabelText('Your question'), 'Savannah?{Enter}');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The advisor could not answer');
    expect(alert).toHaveTextContent('No data snapshot is published');
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(advisorAnswer.answer)).toBeInTheDocument();
    // The question was not repeated in the transcript.
    expect(screen.getAllByText('Savannah?')).toHaveLength(1);
  });

  it('starts a new chat with a new session id and an empty transcript', async () => {
    mockApi({ '/meta': meta, '/advisor/chat': advisorAnswer });
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);
    const first = window.sessionStorage.getItem(SESSION_KEY);
    await user.click(screen.getByRole('button', { name: 'How many ships are waiting at Savannah?' }));
    await screen.findByText(advisorAnswer.answer);

    await user.click(screen.getByRole('button', { name: 'New chat' }));
    await waitFor(() => expect(screen.queryByText(advisorAnswer.answer)).not.toBeInTheDocument());
    const second = window.sessionStorage.getItem(SESSION_KEY);
    expect(second).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).not.toBe(first);
    expect(window.sessionStorage.getItem('dockwise.advisor.transcript')).toBe('[]');
  });
});

describe('advisor helpers', () => {
  it('describes the grounding check', () => {
    expect(groundingSummary({ numbers_checked: 0, ungrounded: [], grounded: true }).label).toBe('No figures to check');
    expect(groundingSummary({ numbers_checked: 4, ungrounded: [], grounded: true }).tone).toBe('ok');
    expect(groundingSummary({ numbers_checked: 4, ungrounded: ['1', '2'], grounded: false }).label).toBe('2 numbers not found in the data');
  });

  it('accepts only well-formed stored turns', () => {
    expect(isTurn({ id: 'a', role: 'user', text: 'hi' })).toBe(true);
    expect(isTurn({ id: 'a', role: 'assistant', text: 'x', answer: advisorAnswer })).toBe(true);
    expect(isTurn({ id: 'a', role: 'system', text: 'x' })).toBe(false);
    expect(isTurn({ id: 'a', role: 'assistant', text: 'x', answer: { answer: 1 } })).toBe(false);
    expect(isTurn('nope')).toBe(false);
  });
});
