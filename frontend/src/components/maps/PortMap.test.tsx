import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import L from 'leaflet';
import { MemoryRouter } from 'react-router';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PortSummary } from '../../api/types';
import { statusMeta } from '../../lib/display';
import { aberdeen, albany, charleston, savannah } from '../../test/fixtures';
import { jsonResponse } from '../../test/http';
import type { MapFile } from './chart';
import { LABEL_HEIGHT, placeLabels, textWidth, type Labelled } from './portLabels';
import { markRadius, pickPort, portMark } from './portMarkers';
import { PortMap } from './PortMap';

describe('markRadius', () => {
  it('gives twice the ships twice the area', () => {
    expect(markRadius(40, 1322) ** 2 / markRadius(20, 1322) ** 2).toBeCloseTo(2);
  });
  it('keeps a port without ships in sight, and is smaller on a small map', () => {
    expect(markRadius(0, 1322)).toBeGreaterThan(2);
    expect(markRadius(20, 342)).toBeLessThan(markRadius(20, 1322));
  });
});

describe('portMark', () => {
  it('is a ring of one size without a figure, whatever the status', () => {
    expect(portMark(statusMeta('high'), null, 1322).shape).toBe('ring');
    expect(portMark(statusMeta('high'), 5, 1322).shape).toBe('diamond');
  });
});

describe('pickPort', () => {
  const large = { slug: 'large', x: 100, y: 100, mark: { outer: 20 } };
  const small = { slug: 'small', x: 110, y: 100, mark: { outer: 3 } };
  it('takes the small mark that lies on a large one, and the large one beside it', () => {
    expect(pickPort([large, small], 111, 101, 12)).toBe('small');
    expect(pickPort([small, large], 111, 101, 12)).toBe('small');
    expect(pickPort([large, small], 92, 100, 12)).toBe('large');
  });
  it('takes the nearest one beside all marks, and none from far away', () => {
    expect(pickPort([small, { ...small, slug: 'other', x: 130 }], 122, 100, 12)).toBe('other');
    expect(pickPort([large, small], 160, 100, 12)).toBeNull();
  });
});

describe('placeLabels', () => {
  const reach = (r: number) => ({ side: r, top: r, bottom: r });
  const at = (slug: string, x: number, y: number, radius = 10): Labelled => ({ slug, x, y, radius, reach: reach(radius), width: 60 });
  const map = { width: 400, height: 300 };
  const sides = (ports: Labelled[], more = {}) => Object.fromEntries(placeLabels(ports, { ...map, ...more }).map(({ slug, anchor, dy }) => [slug, `${anchor}${anchor === 'middle' ? (dy < 0 ? ' above' : ' below') : ''}`]));

  it('puts a name at the right, or at the first free side after that', () => {
    expect(sides([at('a', 200, 150)])).toEqual({ a: 'start' });
    expect(sides([at('a', 380, 150)])).toEqual({ a: 'end' });
    expect(sides([at('a', 200, 150), at('b', 240, 150)])).toEqual({ a: 'end', b: 'start' });
    expect(sides([at('a', 200, 150), at('right', 240, 150), at('left', 160, 150)]).a).toBe('middle above');
  });
  it('covers a small mark only when no side is free of them', () => {
    expect(sides([at('a', 200, 150), at('dot', 230, 150, 2)]).a).toBe('end');
    expect(sides([at('a', 200, 150), at('e', 230, 150, 2), at('w', 170, 150, 2), at('n', 200, 130, 2), at('s', 200, 170, 2)]).a).toBe('start');
  });
  it('moves a name in from the side of the map', () => {
    const [name] = placeLabels([at('a', 12, 150), at('b', 40, 150)], map);
    expect(name).toMatchObject({ slug: 'a', anchor: 'middle' });
    expect(12 + (name?.dx ?? 0) - 30).toBeGreaterThanOrEqual(0);
  });
  it('leaves out what does not fit, what a note covers and what is over the limit', () => {
    const crowd = Array.from({ length: 12 }, (_, i) => at(`p${i}`, 200 + 3 * i, 150 + 3 * i));
    const placed = placeLabels(crowd, map);
    expect(placed.length).toBeLessThan(crowd.length);
    const boxes = placed.map(({ slug, anchor, dx, dy }) => {
      const port = crowd.find((p) => p.slug === slug) as Labelled;
      const left = port.x + dx - (anchor === 'start' ? 0 : anchor === 'end' ? 60 : 30);
      return { left, right: left + 60, top: port.y + dy, bottom: port.y + dy + LABEL_HEIGHT };
    });
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).toBe(false)));
    expect(placeLabels([at('a', 200, 150)], { ...map, taken: [{ left: 0, top: 0, right: 400, bottom: 300 }] })).toEqual([]);
    expect(placeLabels([at('a', 100, 50), at('b', 100, 250)], { ...map, limit: 1 }).map((p) => p.slug)).toEqual(['a']);
  });
  it('covers a small mark if it must, but never one with a raised status', () => {
    const small = (slug: string, x: number, y: number, raised = false) => ({ ...at(slug, x, y, 3), raised });
    const around = (raised: boolean) => [at('a', 200, 150), small('r', 230, 150, raised), small('l', 170, 150), small('u', 200, 128), small('d', 200, 172)];
    expect(sides(around(false), { limit: 1 })).toEqual({ a: 'start' });
    expect(sides(around(true), { limit: 1 })).toEqual({ a: 'end' });
  });
  it('knows a long text from a short one', () => {
    expect(textWidth('Los Angeles-Long Beach', 13)).toBeGreaterThan(textWidth('Mobile', 13) * 3);
  });
});

/** Lets a test choose the width; Leaflet asks the container, and jsdom knows no layout. */
let width = 1200;
const sizes = { clientWidth: () => width, clientHeight: () => Math.round(width * 0.6) };
const saved = Object.keys(sizes).map((key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const);
const browser = { svg: L.Browser.svg, any3d: L.Browser.any3d };
beforeAll(() => {
  // jsdom has SVG but not the method that Leaflet looks for; without `any3d` there are only whole zoom steps.
  Object.assign(L.Browser, { svg: true, any3d: true });
  for (const [key, get] of Object.entries(sizes)) Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get });
});
afterAll(() => {
  Object.assign(L.Browser, browser);
  for (const [key, descriptor] of saved) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, key);
  }
});

const outline: MapFile = {
  scale: 10,
  bounds: [-170, 10, -50, 60],
  cuts: [],
  sources: ['Natural Earth'],
  land: [[[-1200, 300, 400, 0, 0, 150, -400, 0]]],
};
const honolulu: PortSummary = { ...savannah, port: 'Honolulu', key: 'Honolulu', slug: 'honolulu', region: 'Hawaii', lat: 21.3, lon: -157.87, waiting: 0.4 };
const all = [aberdeen, albany, charleston, savannah, honolulu];

const FILES: Record<string, MapFile> = { '/maps/us.json': outline, '/maps/us-land.json': outline };

function renderMap(props: Partial<Parameters<typeof PortMap>[0]> = {}, files = FILES) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const file = files[String(input)];
    return file ? jsonResponse(file) : jsonResponse({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient();
  const map = (now: typeof props) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <button type="button">Before</button>
        <PortMap ports={all} tableId="ports-table" {...now} />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const { container, rerender } = render(map(props));
  return {
    container,
    show: (next: typeof props) => rerender(map(next)),
    fetched: () => fetchMock.mock.calls.map(([input]) => String(input)),
    settled: () => waitFor(() => expect(client.isFetching()).toBe(0)),
  };
}

/** The mark of a port. Its name is "Savannah, 9.8 ships waiting, Normal". */
const mark = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name},`) });
const marks = () => screen.getAllByRole('button', { name: /ships waiting, / }).map((element) => element.getAttribute('title'));
const pressKey = (key: string) => fireEvent.keyDown(document.activeElement as Element, { key, code: key === ' ' ? 'Space' : key });

/** Press the map with the pointer where a mark is. */
function pressMark(name: string) {
  const element = mark(name);
  const [, x, y] = /translate(?:3d)?\((-?[\d.]+)px, ?(-?[\d.]+)px/.exec(element.style.transform) ?? [];
  fireEvent.click(element, { detail: 1, clientX: Number(x), clientY: Number(y) });
}

describe('PortMap', () => {
  beforeEach(() => {
    width = 1200;
    vi.stubEnv('VITE_TILE_URL', '');
  });

  it('has a named stop for the keyboard at each port, the longest queue first', async () => {
    const { settled } = renderMap();
    await settled();
    expect(marks()).toEqual([
      'Savannah, 9.8 ships waiting, Normal',
      'Charleston, 5.5 ships waiting, High',
      'Aberdeen, 1.8 ships waiting, Elevated',
      'Albany, no figure for ships waiting, No status',
    ]);
    expect(mark('Savannah')).toHaveAttribute('tabindex', '0');
    expect(mark('Savannah')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('link', { name: 'Skip map: same figures in the table' })).toHaveAttribute('href', '#ports-table');
  });

  it('counts the ports of each status and explains the sizes', () => {
    renderMap();
    const key = within(screen.getByRole('list', { name: 'Ports on the map by status' })).getAllByRole('listitem');
    expect(key.map((item) => item.textContent)).toEqual(['Normal2 ports', 'Elevated1', 'High1', 'No status1']);
    expect(screen.getByRole('figure', { name: 'Size of the marks: 50, 20, 5 ships waiting' })).toBeInTheDocument();
  });

  it('shows the US alone at first, and names the ports that are off it', async () => {
    const { container, fetched, settled } = renderMap();
    await settled();
    expect(fetched()).toEqual(['/maps/us-land.json']);
    await waitFor(() => expect(container.querySelector('path.chart-land')).not.toBeNull());
    expect(container).toHaveTextContent('Hawaii, off this map');
    expect(container).toHaveTextContent('Honolulu 0.4 ships waiting, Normal');
    expect(screen.queryByRole('button', { name: /^Honolulu/ })).toBeNull();
  });

  it('shows one region with its neighbours', async () => {
    const { container, fetched, settled, show } = renderMap();
    show({ ports: [honolulu], region: 'Hawaii' });
    await waitFor(() => expect(fetched()).toContain('/maps/us.json'));
    await settled();
    expect(marks()).toEqual(['Honolulu, 0.4 ships waiting, Normal']);
    expect(container).not.toHaveTextContent('off this map');
  });

  it('falls back to the whole continent when the outline of the US is missing', async () => {
    const { container, fetched } = renderMap({}, { '/maps/us.json': outline });
    await waitFor(() => expect(container.querySelector('path.chart-land')).not.toBeNull());
    expect(fetched()).toEqual(['/maps/us-land.json', '/maps/us.json']);
  });

  it.each([
    ['Enter', 'Enter'],
    ['Space', ' '],
  ])('opens a mark with %s, moves the focus into its card, and gives it back on Escape', async (_, key) => {
    const { settled } = renderMap();
    await settled();
    act(() => mark('Savannah').focus());
    pressKey(key);
    const card = screen.getByRole('dialog', { name: 'Savannah' });
    expect(within(card).getByRole('link', { name: 'Savannah' })).toHaveFocus();
    expect(within(card).getByRole('link', { name: 'Savannah' })).toHaveAttribute('href', '/ports/savannah');
    expect(within(card).getByRole('link', { name: 'See this port' })).toHaveAttribute('href', '/ports/savannah');
    expect(card).toHaveTextContent('Normal');
    expect(card).toHaveTextContent('Ships waiting9.8');
    expect(card).toHaveTextContent('At berth8.8');
    expect(card).toHaveTextContent('Against normal−14%');
    expect(mark('Savannah')).toHaveAttribute('aria-expanded', 'true');
    pressKey('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mark('Savannah')).toHaveFocus();
  });

  it('leads from the card to the next mark, which opens without a jump back', async () => {
    const user = userEvent.setup();
    const { settled } = renderMap();
    await settled();
    act(() => mark('Savannah').focus());
    pressKey('Enter');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'See this port' })).toHaveFocus();
    await user.tab();
    expect(mark('Charleston')).toHaveFocus();
    expect(screen.queryByRole('dialog')).toBeNull();
    pressKey('Enter');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(within(screen.getByRole('dialog', { name: 'Charleston' })).getByRole('link', { name: 'Charleston' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(mark('Charleston')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Charleston' })).toHaveFocus();
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mark('Charleston')).toHaveFocus();
  });

  it('opens a mark with the pointer and leaves the focus where it is', async () => {
    const { settled } = renderMap();
    await settled();
    act(() => screen.getByRole('button', { name: 'Before' }).focus());
    pressMark('Charleston');
    expect(screen.getByRole('dialog', { name: 'Charleston' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();
    pressMark('Savannah');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Savannah' })).toBeInTheDocument();
    pressMark('Savannah');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();
  });

  it('opens for a screen reader, whose press has no place on the map', async () => {
    const { settled } = renderMap();
    await settled();
    fireEvent.click(mark('Aberdeen'), { detail: 0 });
    expect(within(screen.getByRole('dialog', { name: 'Aberdeen' })).getByRole('link', { name: 'Aberdeen' })).toHaveFocus();
  });

  it('gives the reason for a missing figure, and never a 0', async () => {
    const quiet: PortSummary = { ...savannah, port: 'Quiet', slug: 'quiet', waiting: 0.1, vs_normal_pct: null, normal: { ...savannah.normal, waiting_mean: 0.1 } as PortSummary['normal'] };
    const { settled } = renderMap({ ports: [quiet, albany] });
    await settled();
    fireEvent.click(mark('Quiet'), { detail: 0 });
    expect(screen.getByRole('dialog')).toHaveTextContent('Normal level under 0.5 ships');
    fireEvent.click(mark('Albany'), { detail: 0 });
    const card = screen.getByRole('dialog', { name: 'Albany' });
    expect(card).toHaveTextContent('Not available');
    expect(card).not.toHaveTextContent('0.0');
  });

  it('closes the card when another region is picked', async () => {
    const { settled, show } = renderMap();
    await settled();
    fireEvent.click(mark('Savannah'), { detail: 0 });
    show({ ports: [savannah, charleston], region: 'East Coast' });
    expect(screen.queryByRole('dialog')).toBeNull();
    show({});
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('puts the card and the notes under a small map', async () => {
    width = 342;
    const { settled } = renderMap();
    await settled();
    const map = screen.getByRole('region', { name: /^Map of the monitored ports/ });
    fireEvent.click(mark('Savannah'), { detail: 0 });
    const card = screen.getByRole('dialog', { name: 'Savannah' });
    expect(map).not.toContainElement(card);
    expect(map.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Savannah' })).toHaveFocus();
    pressKey('Escape');
    expect(mark('Savannah')).toHaveFocus();
  });
});
