import { vi } from 'vitest';

type Responder = (url: URL, init?: RequestInit) => Response | Promise<Response>;
export type Routes = Record<string, unknown>;

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function urlOf(input: RequestInfo | URL): URL {
  if (input instanceof URL) return input;
  return new URL(typeof input === 'string' ? input : input.url, 'http://localhost');
}

/**
 * Replace fetch with a router keyed by API path (the part after /api/v3). A route is a
 * payload (answered 200) or a function returning a Response. Unknown paths answer 404
 * without candidates, as a missing endpoint would.
 */
export function mockApi(routes: Routes) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = urlOf(input);
    const path = url.pathname.replace(/^\/api\/v3/, '');
    const route = routes[path];
    if (route === undefined) return jsonResponse({ detail: 'Not Found' }, 404);
    if (typeof route === 'function') return (route as Responder)(url, init);
    return jsonResponse(route);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
