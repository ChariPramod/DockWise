import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdvisorAnswer } from '../api/types';
import { advisorAnswer as fixture, meta, portsResponse } from '../test/fixtures';
import { jsonResponse, mockApi } from '../test/http';
import { renderPage } from '../test/render';
import { checkResult, nameList, sourceLine } from './advisor/answerCheck';
import { advisorChat, isTurn } from './advisorChat';
import AdvisorPage from './AdvisorPage';

const advisorAnswer: AdvisorAnswer = { ...fixture, tool_calls: [{ name: 'get_port_status', args: { port: 'Savannah' }, ok: true }] };
const SESSION_KEY = 'dockwise.advisor.session';
const SPINNER = 'The advisor is looking this up…';

// The conversation outlives the page by design; start every test from an empty tab.
beforeEach(() => {
  advisorChat.forget();
});

/** The advisor and one other page, to leave and come back. */
function renderWithElsewhere() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/advisor', element: <AdvisorPage /> },
      { path: '/elsewhere', element: <h1>Somewhere else</h1> },
    ],
    { initialEntries: ['/advisor'] },
  );
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { client, router };
}

/** A chat endpoint that answers only when told to. */
function heldChat(response: () => Response) {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  mockApi({
    '/meta': meta,
    '/advisor/chat': async () => {
      await released;
      return response();
    },
  });
  return () => release();
}

/** Finds the words of an answer, whose dates have an element of their own. */
const saying = (text: string) => (_: string, element: Element | null) => element?.parentElement?.className === 'answer-text' && element.textContent === text;

describe('AdvisorPage', () => {
  it('sets the lines of a comparison as a list, and nothing else of the text as markup', async () => {
    const answer = 'Comparison on 2026-09-30:\n- Charleston: 0.1 waiting, median wait 0 h\n- Savannah: 3.1 waiting\n**Fewest** <b>ships</b> waiting: Charleston.';
    mockApi({ '/meta': meta, '/ports': portsResponse, '/advisor/chat': { ...advisorAnswer, answer } });
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);
    await user.type(screen.getByLabelText('Your question'), 'Compare them');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const line = await screen.findByText(/^Savannah: 3.1 waiting$/);
    expect(line.parentElement?.tagName).toBe('UL');
    expect(line.parentElement).toHaveTextContent('Charleston: 0.1 waiting, median wait 0 hSavannah: 3.1 waiting');
    expect(screen.getByText('**Fewest** <b>ships</b> waiting: Charleston.')).toBeInTheDocument();
  });

  it('sends the question with a stored session id, and says what was checked and where the figures come from', async () => {
    const fetchMock = mockApi({ '/meta': meta, '/ports': portsResponse, '/advisor/chat': advisorAnswer });
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);

    const sessionId = window.sessionStorage.getItem(SESSION_KEY);
    expect(sessionId).toMatch(/^[0-9a-f-]{36}$/);

    await user.type(screen.getByLabelText('Your question'), 'How many ships are waiting at Savannah?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    const log = screen.getByRole('log');
    expect(await within(log).findByText(saying(advisorAnswer.answer))).toBeInTheDocument();
    expect(log).toHaveTextContent('You asked: How many ships are waiting at Savannah?');
    expect(within(log).getByText('1 number checked, found in the data')).toBeInTheDocument();
    expect(within(log).getByText('Mar 18, 2025')).toBeInTheDocument();
    expect(within(log).getByText('Source: Port status, Savannah')).toBeInTheDocument();
    // For developers, not for readers: the provider, the tool names, the conversation id.
    expect(log).not.toHaveTextContent(/offline|get_port_status/);
    expect(document.body).not.toHaveTextContent(String(sessionId).slice(0, 8));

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

    expect(await screen.findByText(/^The language model was not used for this answer/)).toHaveTextContent('(rate limited)');
    expect(screen.getByText('1 number not found in the data: 42.0')).toBeInTheDocument();
    expect(screen.getByText('Check it against the port pages before you rely on it.')).toBeInTheDocument();
    // The answer itself is not changed.
    expect(screen.getByText(saying(advisorAnswer.answer))).toBeInTheDocument();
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
    expect(await screen.findByText(saying(advisorAnswer.answer))).toBeInTheDocument();
    // The question was not repeated in the transcript.
    expect(screen.getAllByText('Savannah?')).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('starts a new chat with a new session id and an empty transcript', async () => {
    mockApi({ '/meta': meta, '/advisor/chat': advisorAnswer });
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);
    const first = window.sessionStorage.getItem(SESSION_KEY);
    await user.click(screen.getByRole('button', { name: 'How many ships are waiting at Savannah?' }));
    await screen.findByText(saying(advisorAnswer.answer));

    await user.click(screen.getByRole('button', { name: 'New chat' }));
    await waitFor(() => expect(screen.queryByText(saying(advisorAnswer.answer))).not.toBeInTheDocument());
    const second = window.sessionStorage.getItem(SESSION_KEY);
    expect(second).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).not.toBe(first);
    expect(window.sessionStorage.getItem('dockwise.advisor.transcript')).toBe('[]');
  });

  it('keeps an answer that arrives after the user left the page, and shows the wait meanwhile', async () => {
    const release = heldChat(() => jsonResponse(advisorAnswer));
    const user = userEvent.setup();
    const { client, router } = renderWithElsewhere();
    await user.type(screen.getByLabelText('Your question'), 'Savannah?{Enter}');
    expect(await screen.findByText(SPINNER)).toBeInTheDocument();

    // Leave and come back while the question is still being answered.
    await act(() => router.navigate('/elsewhere'));
    expect(screen.getByRole('heading', { name: 'Somewhere else' })).toBeInTheDocument();
    await act(() => router.navigate('/advisor'));
    expect(screen.getByText('Savannah?')).toBeInTheDocument();
    expect(screen.getByText(SPINNER)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('aria-disabled', 'true');

    // Leave again; the answer arrives while the page is closed.
    await act(() => router.navigate('/elsewhere'));
    release();
    await waitFor(() => expect(client.isMutating()).toBe(0));
    await act(() => router.navigate('/advisor'));

    const log = screen.getByRole('log');
    expect(within(log).getByText(saying(advisorAnswer.answer))).toBeInTheDocument();
    expect(within(log).getByText('Savannah?')).toBeInTheDocument();
    expect(screen.queryByText(SPINNER)).not.toBeInTheDocument();
    expect(JSON.parse(window.sessionStorage.getItem('dockwise.advisor.transcript') ?? '[]')).toHaveLength(2);
  });

  it('keeps an error that arrives after the user left the page, with its retry', async () => {
    const release = heldChat(() => jsonResponse({ detail: 'no serving snapshot' }, 503));
    const user = userEvent.setup();
    const { client, router } = renderWithElsewhere();
    await user.type(screen.getByLabelText('Your question'), 'Savannah?{Enter}');
    await screen.findByText(SPINNER);

    await act(() => router.navigate('/elsewhere'));
    release();
    await waitFor(() => expect(client.isMutating()).toBe(0));
    await act(() => router.navigate('/advisor'));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('The advisor could not answer');
    expect(alert).toHaveTextContent('No data snapshot is published');
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(screen.queryByText(SPINNER)).not.toBeInTheDocument();
  });

  it('drops an answer meant for a conversation the user replaced with a new chat', async () => {
    const release = heldChat(() => jsonResponse(advisorAnswer));
    const user = userEvent.setup();
    const { client } = renderWithElsewhere();
    await user.type(screen.getByLabelText('Your question'), 'Savannah?{Enter}');
    await screen.findByText(SPINNER);

    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(screen.queryByText(SPINNER)).not.toBeInTheDocument();
    release();
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(screen.queryByText(saying(advisorAnswer.answer))).not.toBeInTheDocument();
    expect(screen.getByText('No questions yet. Type one below or start from an example.')).toBeInTheDocument();
  });
});

describe('the question field', () => {
  it('sends on Enter, not on Shift and Enter and not while a word is being composed', async () => {
    const fetchMock = mockApi({ '/meta': meta, '/advisor/chat': advisorAnswer });
    const asked = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/advisor/chat')).length;
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);
    const field = screen.getByLabelText('Your question');
    await user.type(field, 'Savannah?{Shift>}{Enter}{/Shift}');
    expect(field).toHaveValue('Savannah?\n');
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    expect(asked()).toBe(0);
    await user.type(field, '{Enter}');
    await waitFor(() => expect(asked()).toBe(1));
    expect(field).toHaveValue('');
  });

  it('says how many characters are left near the end, and not before', () => {
    mockApi({ '/meta': meta });
    renderPage(<AdvisorPage />);
    const field = screen.getByLabelText('Your question');
    expect(field).toHaveAccessibleDescription('Enter sends, Shift and Enter starts a new line');
    fireEvent.change(field, { target: { value: 'a'.repeat(1850) } });
    expect(field).toHaveAccessibleDescription('150 characters left');
  });

  it('takes no second question while an answer is on its way, and keeps the focus', async () => {
    const release = heldChat(() => jsonResponse(advisorAnswer));
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);
    const field = screen.getByLabelText('Your question');
    await user.type(field, 'Savannah?{Enter}');
    await screen.findByText(SPINNER);
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('readonly');
    await user.click(screen.getByRole('button', { name: 'Compare Charleston and Savannah.' }));
    expect(within(screen.getByRole('log')).queryByText('Compare Charleston and Savannah.')).not.toBeInTheDocument();
    release();
    expect(await screen.findByText(saying(advisorAnswer.answer))).toBeInTheDocument();
  });
});

describe('on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens with the examples and folds them into the ask bar once there is a conversation', async () => {
    mockApi({ '/meta': meta, '/advisor/chat': advisorAnswer });
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);
    expect(screen.getByRole('heading', { level: 2, name: 'Example questions' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Conversation' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'How many ships are waiting at Savannah?' }));
    expect(await screen.findByText(saying(advisorAnswer.answer))).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Conversation' })).toBeInTheDocument();
    // The pressed example is gone, so the focus is on the question it asked.
    expect(document.activeElement).toHaveTextContent('How many ships are waiting at Savannah?');

    const row = screen.getByRole('button', { name: 'Example questions' });
    expect(screen.queryByRole('button', { name: 'Compare Charleston and Savannah.' })).not.toBeInTheDocument();
    await user.click(row);
    await user.keyboard('{Escape}');
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(row).toHaveFocus();
    await user.click(row);
    await user.click(screen.getByRole('button', { name: 'Compare Charleston and Savannah.' }));
    expect(row).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(screen.getAllByText(saying(advisorAnswer.answer))).toHaveLength(2));
  });

  it('starts a new line on Enter: only the button sends', async () => {
    mockApi({ '/meta': meta, '/advisor/chat': advisorAnswer });
    const user = userEvent.setup();
    renderPage(<AdvisorPage />);
    const field = screen.getByLabelText('Your question');
    await user.type(field, 'Savannah?{Enter}');
    expect(field).toHaveValue('Savannah?\n');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(saying(advisorAnswer.answer))).toBeInTheDocument();
  });
});

describe('advisor helpers', () => {
  const check = (numbers_checked: number, ungrounded: string[] = [], answer = 'words') =>
    checkResult({ answer, grounding: { numbers_checked, ungrounded, grounded: ungrounded.length === 0 } });

  it('says what the number check found, and no more', () => {
    expect(check(6)).toEqual({ icon: 'check', label: '6 numbers checked, all found in the data' });
    expect(check(1).label).toBe('1 number checked, found in the data');
    expect(check(4, ['17', '240'])).toEqual({
      icon: 'info',
      label: '2 numbers not found in the data: 17, 240',
      advice: 'Check them against the port pages before you rely on them.',
    });
  });

  it('does not call an answer without figures when it only repeats text with figures, which is not counted', () => {
    expect(check(0).label).toBe('No figures to check');
    expect(check(0, [], 'Backtest: off by 1.07 ships on average.').label).toBe('No numbers checked');
  });

  it('names each source once, with the names of the ports, and only lookups that worked', () => {
    const line = (tool_calls: AdvisorAnswer['tool_calls'], ports: string[] = []) => sourceLine({ tool_calls, ports }, portsResponse.ports);
    expect(line([{ name: 'compare_ports', args: { ports: ['Charleston', 'Savannah'] }, ok: true }])).toBe(
      'Source: Port comparison, Charleston and Savannah',
    );
    expect(
      line([
        { name: 'get_port_status', args: { port: 'savannah' }, ok: true },
        { name: 'get_port_status', args: { port: 'Savannah' }, ok: true },
        { name: 'get_forecast', args: { port: 'Atlantis' }, ok: false },
        { name: 'explain_method', args: { topic: 'waiting' }, ok: true },
      ], ['Savannah']),
    ).toBe('Sources: Port status, Savannah; Method notes');
    expect(line([{ name: 'rank_ports', args: { region: 'Gulf Coast' }, ok: true }])).toBe('Source: Port ranking, Gulf Coast');
    expect(line([{ name: 'get_anomalies', args: {}, ok: true }], ['Savannah'])).toBe('Source: Flagged periods, Savannah');
    expect(line([])).toBeNull();
    expect(nameList(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 more');
  });

  it('accepts only well-formed stored turns', () => {
    expect(isTurn({ id: 'a', role: 'user', text: 'hi' })).toBe(true);
    expect(isTurn({ id: 'a', role: 'assistant', text: 'x', answer: advisorAnswer })).toBe(true);
    expect(isTurn({ id: 'a', role: 'system', text: 'x' })).toBe(false);
    expect(isTurn({ id: 'a', role: 'assistant', text: 'x', answer: { answer: 1 } })).toBe(false);
    expect(isTurn('nope')).toBe(false);
  });
});
