import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { METHOD_SECTIONS } from '../lib/site';
import { meta, portsResponse } from '../test/fixtures';
import { mockApi } from '../test/http';
import { Band } from './Band';
import { PageHead, SectionHeading } from './Headings';
import { Layout } from './Layout';

let late: ((show: boolean) => void) | undefined;

function open(url: string, methods = <h1>Methods</h1>) {
  const router = createMemoryRouter(
    [
      {
        element: <Layout />,
        children: [
          { path: '/', element: <h1>Overview</h1> },
          { path: '/methods', element: methods },
          { path: '*', element: <h1>Another page</h1> },
        ],
      },
    ],
    { initialEntries: [url] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  mockApi({ '/meta': meta, '/ports': portsResponse });
});
afterEach(() => {
  late = undefined;
  vi.unstubAllGlobals();
});

describe('header', () => {
  it('opens and closes the navigation from its button, and gives the focus back on Escape', () => {
    open('/');
    const button = screen.getByRole('button', { name: 'Menu' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(button.getAttribute('aria-controls') ?? '')).toBe(screen.getByRole('navigation', { name: 'Main' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
  });

  it('closes the navigation when another page opens', async () => {
    open('/');
    const button = screen.getByRole('button', { name: 'Menu' });
    fireEvent.click(button);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Methods' }));
    await screen.findByRole('heading', { name: 'Methods', level: 1 });
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('puts the cursor in the search field, and opens the page of the port that was typed', async () => {
    const router = open('/');
    fireEvent.click(screen.getByRole('button', { name: 'Find a port' }));
    const field = screen.getByRole('combobox', { name: 'Port name' });
    expect(field).toHaveFocus();
    const search = screen.getByRole('search', { name: 'Find a port' });
    await waitFor(() => expect(search.querySelectorAll('option').length).toBe(portsResponse.ports.length));
    fireEvent.change(field, { target: { value: ' Port of Virginia ' } });
    fireEvent.submit(search);
    await waitFor(() => expect(router.state.location.pathname).toBe('/ports/Port%20of%20Virginia'));
    expect(field).toHaveValue('');
  });

  it('stays on the page when nothing was typed', () => {
    const router = open('/');
    fireEvent.submit(screen.getByRole('search', { name: 'Find a port' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it('names the data date', async () => {
    open('/');
    await waitFor(() => expect(within(screen.getByRole('banner')).getByText(/Data date/)).toHaveTextContent('Data date Mar 18, 2025'));
  });
});

describe('footer', () => {
  it('gives the data date in full and leads to the sections of the Methods page', async () => {
    open('/');
    const footer = screen.getByRole('contentinfo');
    await waitFor(() => expect(footer).toHaveTextContent('Data through March 18, 2025'));
    const targets = within(footer)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
      .filter((href) => href?.startsWith('/methods#'));
    expect(targets).toEqual(Object.values(METHOD_SECTIONS).map((id) => `/methods#${id}`));
  });

  it('is dark under the overview and follows the page elsewhere', async () => {
    const router = open('/');
    expect(screen.getByRole('contentinfo')).toHaveAttribute('data-band', 'dark');
    await act(() => router.navigate('/methods'));
    expect(screen.getByRole('contentinfo')).not.toHaveAttribute('data-band');
  });
});

describe('links to a section', () => {
  const scrolled: string[] = [];

  function LateSection() {
    const [ready, setReady] = useState(false);
    late = setReady;
    return (
      <>
        <h1>Methods</h1>
        {ready ? (
          <section id={METHOD_SECTIONS.models} tabIndex={-1}>
            Models
          </section>
        ) : null}
      </>
    );
  }

  beforeEach(() => {
    scrolled.length = 0;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.id);
    };
  });
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('wait for a section that comes with the data, and hold on to it until the reader moves', async () => {
    open(`/methods#${METHOD_SECTIONS.models}`, <LateSection />);
    await waitFor(() => expect(screen.getByRole('contentinfo')).toHaveTextContent('2025'));
    expect(scrolled).toEqual([]);

    act(() => late?.(true));
    await waitFor(() => expect(scrolled).toContain('models'));
    expect(document.getElementById('models')).toHaveFocus();

    // Figures that arrive later push the section down.
    const before = scrolled.length;
    document.querySelector('h1')?.after(document.createElement('p'));
    await waitFor(() => expect(scrolled.length).toBeGreaterThan(before));

    fireEvent.wheel(window);
    const settled = scrolled.length;
    document.querySelector('h1')?.after(document.createElement('p'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(scrolled).toHaveLength(settled);
  });
});

describe('bands and headings', () => {
  it('fixes the scheme only when asked to', () => {
    const { container } = render(
      <>
        <Band>follows</Band>
        <Band as="section" tone="dark" space="none" rails={false} aria-label="Dark">
          fixed
        </Band>
      </>,
    );
    expect(container.firstElementChild).not.toHaveAttribute('data-band');
    const fixed = screen.getByRole('region', { name: 'Dark' });
    expect(fixed).toHaveAttribute('data-band', 'dark');
    expect(fixed.className).toBe('band');
  });

  it('gives a page one h1, and sets a long one smaller on phones', () => {
    const { container, rerender } = render(<PageHead title="Houston" lede="On the Gulf Coast." size="lg" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Houston' })).toBeInTheDocument();
    expect(container.querySelector('.page-head-long')).toBeNull();
    rerender(<PageHead title="Los Angeles-Long Beach" size="lg" />);
    expect(container.querySelector('.page-head-long')).not.toBeNull();
  });

  it('keeps the rank of a heading apart from its size', () => {
    render(
      <SectionHeading level={3} size="h2">
        Forecast
      </SectionHeading>,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Forecast' })).toHaveClass('heading-h2');
  });
});
