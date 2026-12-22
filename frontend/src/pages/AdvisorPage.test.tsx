import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { advisorAnswer, meta } from '../test/fixtures';
import { jsonResponse, mockApi } from '../test/http';
import { renderPage } from '../test/render';
import { advisorChat, isTurn } from './advisorChat';
import AdvisorPage, { groundingSummary } from './AdvisorPage';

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
    expect(screen.getByRole('button', { name: 'Answering…' })).toBeDisabled();

    // Leave again; the answer arrives while the page is closed.
    await act(() => router.navigate('/elsewhere'));
    release();
    await waitFor(() => expect(client.isMutating()).toBe(0));
    await act(() => router.navigate('/advisor'));

    const log = screen.getByRole('log');
    expect(within(log).getByText(advisorAnswer.answer)).toBeInTheDocument();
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
    expect(screen.queryByText(advisorAnswer.answer)).not.toBeInTheDocument();
    expect(screen.getByText('No questions yet. Type one below or start from an example.')).toBeInTheDocument();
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
