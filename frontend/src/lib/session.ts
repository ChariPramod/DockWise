/**
 * The advisor's conversation id and transcript, kept in sessionStorage so a chat
 * survives moving between pages but not closing the tab. Storage can be unavailable
 * (private windows, blocked site data), so every access is guarded and the advisor
 * still works, just without memory across reloads.
 */

const SESSION_KEY = 'dockwise.advisor.session';
const TRANSCRIPT_KEY = 'dockwise.advisor.transcript';
const MAX_STORED_TURNS = 60;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/** A version-4 UUID: crypto.randomUUID where available (secure contexts), else built from getRandomValues. */
export function newSessionId(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  const bytes = new Uint8Array(16);
  c.getRandomValues(bytes);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The stored session id, or a new one (stored) if there is none. The API accepts up to 64 characters. */
export function loadSessionId(): string {
  const store = storage();
  try {
    const existing = store?.getItem(SESSION_KEY);
    if (existing && existing.length <= 64) return existing;
  } catch {
    // fall through to a new id
  }
  const id = newSessionId();
  try {
    store?.setItem(SESSION_KEY, id);
  } catch {
    // storage full or blocked: the id lives for this page only
  }
  return id;
}

/** Start a new conversation: a fresh id and an empty transcript. */
export function resetSession(): string {
  const id = newSessionId();
  const store = storage();
  try {
    store?.setItem(SESSION_KEY, id);
    store?.removeItem(TRANSCRIPT_KEY);
  } catch {
    // ignore
  }
  return id;
}

export function loadTranscript<T>(isTurn: (value: unknown) => value is T): T[] {
  try {
    const raw = storage()?.getItem(TRANSCRIPT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isTurn) : [];
  } catch {
    return [];
  }
}

export function saveTranscript<T>(turns: readonly T[]): void {
  try {
    storage()?.setItem(TRANSCRIPT_KEY, JSON.stringify(turns.slice(-MAX_STORED_TURNS)));
  } catch {
    // ignore: the transcript stays in memory
  }
}
