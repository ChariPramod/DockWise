/**
 * The advisor conversation, kept outside the page so that leaving the page while a
 * question is being answered loses nothing: the answer (or the error) is still added, and
 * on return the page shows it, or the spinner while the answer is still on its way.
 *
 * The mutation's own callbacks write here (`chatHandlers`, given to useAdvisorChat), never
 * mutate()'s, which TanStack Query drops when the page unmounts. The transcript and the
 * conversation id are also saved to sessionStorage, so a chat survives reloading the tab.
 */

import { useSyncExternalStore } from 'react';
import { isRecord } from '../api/client';
import { describeError } from '../api/errors';
import type { AdvisorQuestion } from '../api/queries';
import type { AdvisorAnswer } from '../api/types';
import { loadSessionId, loadTranscript, newSessionId, resetSession, saveTranscript } from '../lib/session';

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

export interface Conversation {
  /** Sent with every question, so the advisor can follow up on earlier ones. */
  sessionId: string;
  turns: readonly Turn[];
  /** The conversation with a question out, if any; an answer for an older one is dropped. */
  pendingSession: string | null;
}

let state: Conversation | null = null;
const listeners = new Set<() => void>();

function current(): Conversation {
  state ??= { sessionId: loadSessionId(), turns: loadTranscript(isTurn), pendingSession: null };
  return state;
}

function update(next: Conversation): void {
  if (next.turns !== current().turns) saveTranscript(next.turns);
  state = next;
  for (const listener of listeners) listener();
}

function turn(role: Turn['role'], text: string, extra: Pick<Turn, 'answer' | 'retry'> = {}): Turn {
  return { id: newSessionId(), role, text, ...extra };
}

export const advisorChat = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getSnapshot: current,

  /**
   * A question goes out: show it and wait for its answer. When it is asked again it is
   * already shown, and the error under it goes. Returns the conversation id.
   */
  asked(text: string, appendQuestion: boolean): string {
    const c = current();
    const turns = appendQuestion ? [...c.turns, turn('user', text)] : c.turns.at(-1)?.role === 'error' ? c.turns.slice(0, -1) : c.turns;
    update({ ...c, turns, pendingSession: c.sessionId });
    return c.sessionId;
  },

  answered(sessionId: string | null, answer: AdvisorAnswer): void {
    const c = current();
    if (c.sessionId !== sessionId) return; // a new chat started meanwhile
    update({ ...c, turns: [...c.turns, turn('assistant', answer.answer, { answer })] });
  },

  failed(sessionId: string | null, question: string, error: unknown): void {
    const c = current();
    if (c.sessionId !== sessionId) return;
    const info = describeError(error);
    update({ ...c, turns: [...c.turns, turn('error', `${info.title}. ${info.message}`, { retry: question })] });
  },

  settled(sessionId: string | null): void {
    const c = current();
    if (c.pendingSession === sessionId) update({ ...c, pendingSession: null });
  },

  /** A new conversation: a new id and an empty transcript. */
  newChat(): void {
    update({ sessionId: resetSession(), turns: [], pendingSession: null });
  },

  /** Forget the conversation held in memory; the next read loads it from sessionStorage again. For tests. */
  forget(): void {
    state = null;
  },
};

/** What to do when a question settles: given to useAdvisorChat, so it runs even after the page unmounts. */
export const chatHandlers = {
  onSuccess: (answer: AdvisorAnswer, vars: AdvisorQuestion) => advisorChat.answered(vars.sessionId, answer),
  onError: (error: Error, vars: AdvisorQuestion) => advisorChat.failed(vars.sessionId, vars.message, error),
  onSettled: (_answer: AdvisorAnswer | undefined, _error: Error | null, vars: AdvisorQuestion) => advisorChat.settled(vars.sessionId),
};

export function useConversation(): Conversation {
  return useSyncExternalStore(advisorChat.subscribe, advisorChat.getSnapshot);
}
