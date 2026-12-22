import { render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { meta, portsResponse } from '../test/fixtures';
import { jsonResponse, mockApi } from '../test/http';
import { Layout } from './Layout';
import { PageDate } from './PageDate';

function open() {
  const router = createMemoryRouter([{ element: <Layout />, children: [{ path: '/', element: <PageDate /> }] }]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const withFreshness = (freshness: Partial<typeof meta.freshness>) =>
  mockApi({ '/meta': { ...meta, freshness: { ...meta.freshness, ...freshness } }, '/ports': portsResponse });

afterEach(() => vi.unstubAllGlobals());

describe('the data date in the head of a page', () => {
  it('says how old the archive is once, and nowhere else on the page', async () => {
    withFreshness({ days_old: 83 });
    open();
    const main = screen.getByRole('main');
    expect(main).toHaveTextContent('Data date Loading…');
    await waitFor(() => expect(main).toHaveTextContent('Data date Mar 18, 2025 Archive, 83 days old'));
    expect(screen.getAllByText(/days old/)).toHaveLength(1);
    expect(screen.queryByText(meta.freshness.note)).not.toBeInTheDocument();
  });

  it('leaves the age out on the data date itself', async () => {
    withFreshness({ days_old: 0 });
    open();
    const main = screen.getByRole('main');
    await waitFor(() => expect(main).toHaveTextContent('Mar 18, 2025'));
    expect(main).not.toHaveTextContent('Archive');
  });

  it('says that the date is unknown when it cannot be read: as an alert here, in words in the header and footer', async () => {
    mockApi({ '/meta': () => jsonResponse({ detail: 'no snapshot' }, 503), '/ports': portsResponse });
    open();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Data date unknown'), { timeout: 4000 });
    expect(within(screen.getByRole('main')).getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('Data date unknown');
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Data date unknown');
  });
});
