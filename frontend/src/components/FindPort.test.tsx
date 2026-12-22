import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PortSummary, PortsResponse } from '../api/types';
import { albany, freshness, meta, savannah } from '../test/fixtures';
import { jsonResponse, mockApi, type Routes } from '../test/http';
import { renderPage } from '../test/render';
import { FindPort } from './FindPort';
import { countRegions, matchPorts, searchKey } from './find/matchPorts';

function port(name: string, region: string, locode: string | null = null, more: Partial<PortSummary> = {}): PortSummary {
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '-');
  return { ...savannah, port: name, key: name, slug, region, locode, ...more };
}

const newOrleans = port('New Orleans', 'Gulf Coast', 'USMSY', { waiting: 17.4 });
const newYork = port('New York-New Jersey', 'East Coast', null, { waiting: 8 });
const PORTS = [
  port('Port of Virginia', 'East Coast', 'USNFF'),
  port('Newport News', 'East Coast', 'USNNS', { waiting: 0 }),
  newYork,
  newOrleans,
  port('New Haven', 'East Coast', 'USHVN', { waiting: 0.5 }),
  port('Los Angeles-Long Beach', 'West Coast', 'USLAX'),
  port('Honolulu', 'Hawaii', 'USHNL'),
  albany,
];
const listOf = (ports: PortSummary[]): PortsResponse => ({ as_of: '2025-03-18', count: ports.length, ports, freshness });
const notFound = (candidates: string[] = []) => () => jsonResponse({ detail: 'no single port matches', candidates }, 404);

function open(routes: Routes = {}, url = '/methods') {
  const fetched = mockApi({ '/meta': meta, '/ports': listOf(PORTS), ...routes });
  const asked = (path: string) => fetched.mock.calls.filter(([to]) => new URL(String(to)).pathname.endsWith(`/api/v3${path}`)).length;
  const onOpen = vi.fn();
  const page = renderPage(<FindPort onOpen={onOpen} />, { path: '*', url });
  const at = () => {
    const { pathname, search, hash } = page.router.state.location;
    return pathname + search + hash;
  };
  return { ...page, asked, at, onOpen, user: userEvent.setup() };
}

const field = () => screen.getByRole('combobox', { name: 'Find a port' });
const names = () => screen.getAllByRole('option').map((o) => o.querySelector('.find-name')?.textContent);
const activeRow = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('matching ports', () => {
  const found = (text: string, ports = PORTS) => matchPorts(ports, text).map((m) => m.port.port);

  it('puts names first, then later words, codes and regions, each group by name', () => {
    const ports = [
      port('Zeeland', 'Gulf Coast'),
      port('Fairhope', 'East Coast', 'USGUL'),
      port('North Gulf', 'East Coast'),
      port('Gulfport', 'Gulf Coast'),
      port('Alton', 'Gulf Coast'),
      port('Boston', 'East Coast', 'USBOS'),
    ];
    expect(found('gul', ports)).toEqual(['Gulfport', 'North Gulf', 'Fairhope', 'Alton', 'Zeeland']);
    expect(found('new')).toEqual(['New Haven', 'New Orleans', 'New York-New Jersey', 'Newport News']);
    expect(found('beach')).toEqual(['Los Angeles-Long Beach']);
  });

  it('looks past case, accents and what stands between or around the words', () => {
    expect(found(' NÉW york, new jersey- ')).toEqual(['New York-New Jersey']);
    expect(searchKey(' - , ')).toBe('');
    expect(found(' - , ')).toEqual([]);
    // Inside a word is no match.
    expect(found('ork')).toEqual([]);
  });

  it('takes a code with or without its country', () => {
    expect(found('uslax')).toEqual(['Los Angeles-Long Beach']);
    expect(found('LA')).toEqual(['Los Angeles-Long Beach']);
  });

  it('says which part of the name was typed', () => {
    const part = (text: string) => {
      const [first] = matchPorts(PORTS, text);
      return first?.typed ? first.port.port.slice(...first.typed) : null;
    };
    expect(part('long beach')).toBe('Long Beach');
    expect(part('york new')).toBe('York-New');
    expect(part('usmsy')).toBeNull();
  });

  it('counts the ports of each region, the largest first', () => {
    expect(countRegions(PORTS)).toEqual([
      { region: 'East Coast', ports: 5 },
      { region: 'Gulf Coast', ports: 1 },
      { region: 'Hawaii', ports: 1 },
      { region: 'West Coast', ports: 1 },
    ]);
  });
});

describe('the field', () => {
  it('asks for the ports only once it is used', async () => {
    const { user, asked, onOpen } = open();
    await waitFor(() => expect(asked('/meta')).toBe(1));
    expect(asked('/ports')).toBe(0);
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    await user.click(field());
    expect(onOpen).toHaveBeenCalled();
    expect(await screen.findByText('Type a port name or its code')).toBeInTheDocument();
    expect(asked('/ports')).toBe(1);
  });

  it('names its rows in full, and points at the active one', async () => {
    const { user } = open();
    await user.type(field(), 'new');
    const list = await screen.findByRole('listbox', { name: 'Ports' });
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(field()).toHaveAttribute('aria-controls', list.id);
    expect(within(list).getByRole('option', { name: /^New Orleans, ?Gulf Coast, ?Normal, ?17\.4 ?ships waiting$/ })).toBeInTheDocument();
    expect(activeRow()).toBe(within(list).getByRole('option', { selected: true }));
    expect(screen.getByRole('status')).toHaveTextContent('4 ports');

    await user.clear(field());
    await user.type(field(), 'alb');
    expect(screen.getByRole('option', { name: /^Albany, ?East Coast, ?No status, ?Not available: no figure for this port on the data date$/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/^1 port$/);
  });

  it('shows eight ports at most, and says of how many', async () => {
    const gulf = Array.from({ length: 23 }, (_, i) => port(`Port ${String.fromCharCode(97 + i)}`, 'Gulf Coast'));
    const { user } = open({ '/ports': listOf(gulf) });
    await user.type(field(), 'gulf');
    expect(await screen.findAllByRole('option')).toHaveLength(8);
    expect(screen.getAllByText('8 of 23 ports')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('8 of 23 ports');
  });

  it('has the first port active at once, moves round with the arrows and opens with Enter', async () => {
    const { user, at } = open();
    await user.type(field(), 'new');
    await screen.findByRole('listbox');
    expect(activeRow()).toHaveAccessibleName(/^New Haven/);
    await user.keyboard('{ArrowUp}');
    expect(activeRow()).toHaveAccessibleName(/^Newport News/);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(activeRow()).toHaveAccessibleName(/^New Orleans/);
    expect(field()).toHaveFocus();
    // Another text starts at the first row again.
    await user.type(field(), ' ');
    expect(activeRow()).toHaveAccessibleName(/^New Haven/);

    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(at()).toBe('/ports/new-orleans'));
    expect(field()).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('does nothing on Enter in the list of regions until an arrow key was pressed', async () => {
    const { user, at } = open();
    await user.click(field());
    await screen.findByRole('listbox', { name: 'Regions' });
    expect(field()).not.toHaveAttribute('aria-activedescendant');
    await user.keyboard('{Enter}');
    expect(at()).toBe('/methods');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(activeRow()).toHaveAccessibleName(/^Gulf Coast, ?1 port$/);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(at()).toBe('/?region=Gulf%20Coast#map'));
  });

  it('closes on the first Escape and is emptied by the second', async () => {
    const { user } = open();
    await user.type(field(), 'new');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(field()).toHaveValue('new');
    await user.keyboard('{Escape}');
    expect(field()).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(field()).toHaveFocus();
  });

  it('has one highlight for the pointer and the keys, and opens the row that is pressed', async () => {
    const { user, at } = open();
    await user.type(field(), 'new');
    await user.hover(await screen.findByRole('option', { name: /^New York/ }));
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(1);
    await user.keyboard('{ArrowDown}');
    expect(activeRow()).toHaveAccessibleName(/^Newport News/);
    await user.click(screen.getByRole('option', { name: /^New York/ }));
    await waitFor(() => expect(at()).toBe('/ports/new-york-new-jersey'));
  });

  it('closes when the focus moves on, and when another page opens', async () => {
    const { user, router } = open();
    await user.click(field());
    await screen.findByRole('listbox');
    await user.tab();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.click(field());
    await screen.findByRole('listbox');
    await act(() => router.navigate('/alerts'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});

describe('a text that no port in the list fits', () => {
  it('is looked up once, after a pause, before the page says that nothing matches', async () => {
    const { user, asked } = open({ '/ports/xyz': notFound() });
    await user.type(field(), 'xyz');
    expect(await screen.findByRole('listbox', { name: 'Regions' })).toBeInTheDocument();
    expect(screen.queryByText('No port matches')).not.toBeInTheDocument();
    expect(asked('/ports/xyz')).toBe(0);

    expect(await screen.findAllByText('No port matches')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('No port matches');
    expect(screen.getByText('DockWise covers 8 US ports. Look through a region instead.')).toBeInTheDocument();
    expect([asked('/ports/x'), asked('/ports/xy'), asked('/ports/xyz')]).toEqual([0, 0, 1]);
  });

  it('can be another name of a port', async () => {
    const { user, at } = open({ '/ports/nyc': { ...newYork, freshness, recent_anomalies: [] } });
    await user.type(field(), 'nyc');
    await screen.findByRole('listbox', { name: 'Ports' });
    expect(names()).toEqual(['New York-New Jersey']);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(at()).toBe('/ports/new-york-new-jersey'));
  });

  it('can bring suggestions, of which the ports in the list are shown', async () => {
    const { user } = open({ '/ports/nwe': notFound(['New Orleans', 'New Bedford', 'New Haven']) });
    await user.type(field(), 'nwe');
    await screen.findByRole('listbox', { name: 'Ports' });
    expect(names()).toEqual(['New Orleans', 'New Haven']);
  });
});

describe('without a list of ports', () => {
  it('says that it is loading, and offers another try after a failure', async () => {
    let answer: (response: Response) => void = () => {};
    let calls = 0;
    const { user } = open({
      '/ports': () => {
        calls += 1;
        return calls === 1 ? new Promise<Response>((resolve) => (answer = resolve)) : jsonResponse(listOf(PORTS));
      },
    });
    await user.click(field());
    expect(screen.getByText('Loading the ports…')).toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    act(() => answer(jsonResponse({ detail: 'broken' }, 500)));
    expect(await screen.findAllByText('The list of ports could not be loaded.')).toHaveLength(2);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(field()).toHaveFocus();
    expect(await screen.findByRole('listbox', { name: 'Regions' })).toBeInTheDocument();
  });

  it('is off when the API gives nothing at all', async () => {
    open({ '/meta': () => jsonResponse({ detail: 'broken' }, 500) });
    expect(field()).toBeEnabled();
    await waitFor(() => expect(field()).toBeDisabled());
  });
});

describe('on a phone', () => {
  const proto = HTMLDialogElement.prototype;

  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    // jsdom has the element but not its methods. A browser calls close() on Escape too.
    proto.showModal = function () {
      this.open = true;
    };
    proto.close = function () {
      if (!this.open) return;
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });
  afterEach(() => {
    Reflect.deleteProperty(proto, 'showModal');
    Reflect.deleteProperty(proto, 'close');
  });

  const button = () => screen.getByRole('button', { name: 'Find a port' });

  async function openDialog(user: ReturnType<typeof userEvent.setup>) {
    await user.click(button());
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: 'Find a port' });
    await within(dialog).findByRole('listbox', { name: 'Regions' });
    return dialog;
  }

  it('opens a dialog with the focus in the field, and gives it back on Close and on Escape', async () => {
    const { user, asked } = open();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(asked('/ports')).toBe(0);
    const dialog = await openDialog(user);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('combobox')).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(button()).toHaveFocus();

    const again = await openDialog(user);
    act(() => again.close());
    await waitFor(() => expect(again).not.toBeInTheDocument());
    expect(button()).toHaveFocus();
  });

  it('is closed by the back button of the browser, which stays on the page', async () => {
    const { user, at } = open();
    const dialog = await openDialog(user);
    act(() => window.history.back());
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(at()).toBe('/methods');
    expect(button()).toHaveFocus();
  });

  it('has a button that empties the field and keeps the focus there', async () => {
    const { user } = open();
    const dialog = await openDialog(user);
    expect(within(dialog).queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    await user.keyboard('new');
    await user.click(within(dialog).getByRole('button', { name: 'Clear' }));
    expect(field()).toHaveValue('');
    expect(field()).toHaveFocus();
  });

  it('opens a port, and leaves nothing of itself in the history', async () => {
    const { user, at, router } = open();
    await openDialog(user);
    await user.keyboard('orleans{Enter}');
    await waitFor(() => expect(at()).toBe('/ports/new-orleans'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await act(() => router.navigate(-1));
    expect(at()).toBe('/methods');
  });

  it('has its button off when the API gives nothing at all', async () => {
    open({ '/meta': () => jsonResponse({ detail: 'broken' }, 500) });
    await waitFor(() => expect(button()).toBeDisabled());
  });
});
