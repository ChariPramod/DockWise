import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import L from 'leaflet';
import type { ReactElement } from 'react';
import { useMap } from 'react-leaflet';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vessel } from '../../api/types';
import { savannah } from '../../test/fixtures';
import { jsonResponse } from '../../test/http';
import { ChartMap } from './BaseMap';
import { usePortArea, type MapFile } from './chart';
import { ScaleBar } from './ChartParts';
import { PortMap } from './PortMap';
import { VesselMap } from './VesselMap';

// Leaflet sizes the map from its container, which jsdom reports as 0 × 0.
const sizes = ['clientWidth', 'clientHeight'] as const;
const saved = sizes.map((key) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, key));
beforeAll(() => {
  // jsdom has SVG elements, but not the method that Leaflet looks for.
  Object.assign(L.Browser, { svg: true });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 400 });
});
afterAll(() => {
  sizes.forEach((key, i) => {
    const descriptor = saved[i];
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
  });
});

/** The ships on a map, without the ring of the open one and without the names. */
function marks(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>('.ship-mark'));
}

const outline: MapFile = {
  scale: 10,
  bounds: [-90, 20, -70, 45],
  cuts: [[-90, 20, -70, 45]],
  sources: ['US Census Bureau', 'Natural Earth'],
  land: [[[-820, 300, 20, 0, 0, 40, -20, 0]]],
};
const anchorage = { name: 'Anchorage A', rings: [[[-803, 318, 3, 0, 0, 3]]] };

const waitingShip: Vessel = {
  mmsi: 1,
  name: 'APL SENTOSA',
  class: 'cargo',
  length_m: 369,
  state: 'waiting',
  port: 'Savannah',
  lat: 31.96,
  lon: -80.29,
};
const shipMap = (vessels: Vessel[] | null) => (
  <VesselMap port="savannah" portName="Savannah" at={[32.1, -81.1]} hour="2025-03-18 23:00:00" vessels={vessels} />
);

/** Render with the map files answered from `files`, by path; a path that is not there is a 404. */
function renderMap(element: ReactElement, files: Record<string, unknown> = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const body = files[String(input)];
    if (body === undefined) return jsonResponse({}, 404);
    return typeof body === 'string' ? new Response(body, { headers: { 'Content-Type': 'text/html' } }) : jsonResponse(body);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient();
  const { container } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
  return {
    container,
    client,
    fetched: () => fetchMock.mock.calls.map(([input]) => String(input)),
    credit: () => container.querySelector('.leaflet-control-attribution')?.textContent ?? '',
    /** Wait until every file has loaded or failed. */
    settled: () => waitFor(() => expect(client.isFetching()).toBe(0)),
  };
}

describe('map background', () => {
  beforeEach(() => vi.stubEnv('VITE_TILE_URL', ''));

  it('is our own land for a region, with its credit and without tiles', async () => {
    const { container, credit, fetched } = renderMap(<PortMap ports={[savannah]} region="East Coast" />, {
      '/maps/us.json': outline,
      '/maps/us-land.json': outline,
    });
    await waitFor(() => expect(container.querySelector('path.chart-land')).not.toBeNull());
    expect(container.querySelector('path.chart-coast')).not.toBeNull();
    expect(container.querySelector('path.chart-anchorage')).toBeNull();
    expect(container.querySelector('img.leaflet-tile')).toBeNull();
    expect(credit()).toContain('Coast: US Census Bureau, Natural Earth');
    expect(fetched()).toContain('/maps/us.json');
  });

  it('is the surroundings of the port for ships, with the charted anchorages below the land', async () => {
    const { container, credit, fetched } = renderMap(shipMap([waitingShip]), {
      '/maps/ports/savannah.json': { ...outline, anchorages: [anchorage] },
    });
    await waitFor(() => expect(container.querySelector('path.chart-anchorage')).not.toBeNull());
    expect(container.querySelector('path.chart-land')).not.toBeNull();
    const zIndex = (pane: string) => Number(container.querySelector<HTMLElement>(`.leaflet-${pane}-pane`)?.style.zIndex);
    expect(zIndex('anchorages')).toBeLessThan(zIndex('land'));
    expect(credit()).toContain('Anchorages: NOAA');
    expect(fetched()).toEqual(['/maps/ports/savannah.json']);
  });

  it.each([
    ['is missing', undefined],
    ['is the index page of the app', '<!doctype html><title>DockWise</title>'],
    ['is not a map', { hello: 'world' }],
  ])('stays plain water with its marks, and says so, when the file %s', async (_, body) => {
    const files = body === undefined ? {} : { '/maps/ports/savannah.json': body };
    const { container, credit, settled, fetched } = renderMap(shipMap([waitingShip]), files);
    await settled();
    expect(fetched()).toHaveLength(1);
    expect(marks(container)).toHaveLength(1);
    expect(container.querySelector('path.chart-land, path.chart-coast, path.chart-anchorage')).toBeNull();
    expect(container).toHaveTextContent('No coast outline for this port.');
    // Not known is not "none charted".
    expect(container).not.toHaveTextContent('NOAA charts no anchorage');
    expect(credit()).not.toContain('Coast');
    expect(container).not.toHaveTextContent(/error|fail|wrong/i);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('gives way to tiles from VITE_TILE_URL, with their own credit', () => {
    vi.stubEnv('VITE_TILE_URL', 'https://tiles.example.org/{z}/{x}/{y}.png');
    vi.stubEnv('VITE_TILE_ATTRIBUTION', 'Example tiles');
    const { container, credit, fetched } = renderMap(<PortMap ports={[savannah]} />, { '/maps/us.json': outline });
    expect(container.querySelector<HTMLImageElement>('img.leaflet-tile')?.src).toMatch(
      /^https:\/\/tiles\.example\.org\/\d+\/\d+\/\d+\.png$/,
    );
    expect(credit()).toContain('Example tiles');
    expect(credit()).not.toContain('Natural Earth');
    expect(fetched()).toEqual([]);
  });

  it('keeps the anchorages over tiles, credited beside them', async () => {
    vi.stubEnv('VITE_TILE_URL', 'https://tiles.example.org/{z}/{x}/{y}.png');
    vi.stubEnv('VITE_TILE_ATTRIBUTION', 'Example tiles');
    const { container, credit } = renderMap(shipMap([waitingShip]), {
      '/maps/ports/savannah.json': { ...outline, anchorages: [anchorage] },
    });
    await waitFor(() => expect(container.querySelector('path.chart-anchorage')).not.toBeNull());
    expect(container.querySelector('path.chart-land')).toBeNull();
    expect(credit()).toContain('Example tiles');
    expect(credit()).toContain('Anchorages: NOAA');
    expect(credit()).not.toContain('Census');
  });
});

describe('ChartMap', () => {
  beforeEach(() => vi.stubEnv('VITE_TILE_URL', ''));

  // Without 3D transforms, which jsdom does not have, Leaflet only knows whole zoom steps.
  const { any3d } = L.Browser;
  beforeEach(() => void Object.assign(L.Browser, { any3d: true }));
  afterEach(() => void Object.assign(L.Browser, { any3d }));

  it('can fit an area exactly, and can be a picture without controls', async () => {
    let map: L.Map | undefined;
    function Spy() {
      map = useMap();
      return null;
    }
    // Over the equator the area has the shape of the 800 by 400 container.
    const files = { '/maps/ports/savannah.json': { ...outline, bounds: [-20, -20, 20, 20], cuts: [], land: [] } };
    const { container, settled } = renderMap(
      <ChartMap port="savannah" bounds={[[-0.1, -0.2], [0.1, 0.2]]} padding={0} still>
        <Spy />
      </ChartMap>,
      files,
    );
    await settled();
    expect(map?.getBounds().getEast()).toBeCloseTo(0.2, 2);
    expect(map?.getBounds().getNorth()).toBeCloseTo(0.1, 2);
    expect(map?.dragging.enabled()).toBe(false);
    expect(container.querySelector('.leaflet-control-zoom')).toBeNull();
    expect(container.querySelector('.leaflet-container')?.hasAttribute('tabindex')).toBe(false);
  });
});

describe('usePortArea', () => {
  function Note() {
    const { anchorages } = usePortArea('savannah', [[31.96, -80.29]]);
    return <p>{anchorages === undefined ? 'not known' : anchorages.length === 0 ? 'none charted' : `${anchorages.length} charted`}</p>;
  }

  it('tells a port without a charted anchorage from a file that failed', async () => {
    const path = '/maps/ports/savannah.json';
    const none = renderMap(<Note />, { [path]: outline });
    expect(none.container).toHaveTextContent('not known');
    await waitFor(() => expect(none.container).toHaveTextContent('none charted'));
    const some = renderMap(<Note />, { [path]: { ...outline, anchorages: [anchorage] } });
    await waitFor(() => expect(some.container).toHaveTextContent('1 charted'));
    const failed = renderMap(<Note />);
    await failed.settled();
    expect(failed.container).toHaveTextContent('not known');
  });
});

describe('VesselMap', () => {
  beforeEach(() => vi.stubEnv('VITE_TILE_URL', ''));
  const files = { '/maps/ports/savannah.json': { ...outline, anchorages: [anchorage] } };
  // In open water east of the port, far enough from each other to press one of them.
  const tanker: Vessel = { ...waitingShip, mmsi: 2, name: 'STILL WAITING', class: 'tanker', length_m: 183, lat: 31.9, lon: -80.4, waited_hours: 30, p_berth_24h: 0.4 };
  const longWait: Vessel = { ...tanker, mmsi: 3, name: 'LONG WAIT', length_m: null, lat: 31.8, lon: -80.6, waited_hours: 400, p_berth_24h: null, no_estimate_reason: 'waited 400 h; the model covers the first 336 h of a wait' };
  const atBerth: Vessel = { ...waitingShip, mmsi: 4, name: null, state: 'berth', lat: 32.0, lon: -80.9 };
  const idle: Vessel = { ...waitingShip, mmsi: 5, name: 'LAID UP', state: 'idle', lat: 31.7, lon: -80.2 };
  const noFix: Vessel = { ...waitingShip, mmsi: 6, name: 'NO FIX', lat: null, lon: null };
  const all = [tanker, longWait, atBerth, idle, noFix];

  /** Press the map where a ship is drawn. */
  async function press(container: HTMLElement, i: number) {
    const mark = await waitFor(() => {
      const found = marks(container)[i];
      expect(found).toBeDefined();
      return found as HTMLElement;
    });
    const at = /translate(?:3d)?\((-?[\d.]+)px, ?(-?[\d.]+)px/.exec(mark.style.transform);
    const [x, y] = at ? [Number(at[1]), Number(at[2])] : [parseFloat(mark.style.left), parseFloat(mark.style.top)];
    fireEvent.click(container.querySelector('.leaflet-container') as HTMLElement, { clientX: x, clientY: y });
  }

  it('is one picture with the counts, and its marks name no ship and are no stops for the keyboard', async () => {
    const { container, settled } = renderMap(shipMap(all), files);
    await settled();
    expect(screen.getByRole('region', { name: 'Map of the waters off Savannah with 3 ships waiting and 1 at berth' })).toBeInTheDocument();
    expect(marks(container)).toHaveLength(4);
    for (const mark of marks(container)) {
      expect(mark).not.toHaveAttribute('tabindex');
      expect(mark).not.toHaveAttribute('title');
    }
    expect(container.innerHTML).not.toMatch(/STILL WAITING|LONG WAIT|LAID UP|NO FIX/);
    const key = within(screen.getByRole('list', { name: 'Map key' }))
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(key).toEqual(['3 waiting', '1 at berth', '1 idle for over 30 days', 'Charted anchorage', 'Mar 18, 2025, 23:00 UTC']);
    expect(container).toHaveTextContent('Ships in the last hour of the data, so the counts differ from the daily averages.');
    expect(container).toHaveTextContent('1 ship has no position and is only in the list.');
  });

  it('opens a card that says what a ship is, without its name or number', async () => {
    const { container, settled } = renderMap(shipMap(all), files);
    await settled();
    await press(container, 0);
    const card = await screen.findByRole('dialog', { name: 'Tanker, 183 m' });
    expect(card).toHaveTextContent('Waiting');
    expect(card).toHaveTextContent('Waited so far30 hours');
    expect(card).toHaveTextContent('Chance of a berth within 24 hours40%');
    expect(card).not.toHaveTextContent('STILL WAITING');

    // Another one takes its place.
    await press(container, 1);
    const other = await screen.findByRole('dialog', { name: 'Tanker' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(other).toHaveTextContent('Waited too long to judge. The estimate covers only the first 336 hours of a wait.');
    expect(other).not.toHaveTextContent('%');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says of an idle ship that it is not counted, and closes with its button', async () => {
    const { container, settled } = renderMap(shipMap(all), files);
    await settled();
    await press(container, 3);
    const card = await screen.findByRole('dialog', { name: 'Cargo ship, 369 m' });
    expect(card).toHaveTextContent('Idle for over 30 days');
    expect(card).toHaveTextContent('Not counted as waiting.');
    fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says so when NOAA charts no anchorage near the port', async () => {
    const { container, settled } = renderMap(shipMap(all), { '/maps/ports/savannah.json': outline });
    await settled();
    await waitFor(() => expect(container).toHaveTextContent('NOAA charts no anchorage near this port.'));
    expect(screen.getByRole('list', { name: 'Map key' })).not.toHaveTextContent('Charted anchorage');
  });

  it('says that berths can show on land only when one does', async () => {
    const note = /misses some newer slips/;
    // The land of the test file: latitude 30 to 32, longitude 82 to 80 west.
    const land = { ...outline, land: [[[-820, 300, 20, 0, 0, 20, -20, 0]]] };
    const inland = renderMap(shipMap([{ ...atBerth, lat: 31, lon: -81 }]), { '/maps/ports/savannah.json': land });
    await waitFor(() => expect(inland.container).toHaveTextContent(note));
    const afloat = renderMap(shipMap([{ ...atBerth, lat: 31, lon: -79.5 }]), { '/maps/ports/savannah.json': land });
    await afloat.settled();
    expect(afloat.container).not.toHaveTextContent(note);
  });

  it('keeps its place and gives no counts while the ships load', async () => {
    const { container, settled } = renderMap(shipMap(null), files);
    await settled();
    expect(screen.getByRole('status')).toHaveTextContent('Loading the ship positions');
    expect(screen.getByRole('list', { name: 'Map key' })).toHaveTextContent('Ship waiting');
    expect(screen.getByRole('list', { name: 'Map key' })).not.toHaveTextContent(/\d (waiting|at berth)/);
    expect(container).not.toHaveTextContent('NOAA charts no anchorage');
    expect(container.querySelector('.leaflet-container')).toBeNull();
  });

  it('is no map when no ship has a position', () => {
    const { container } = renderMap(shipMap([noFix]), files);
    expect(container).toHaveTextContent('1 ship has no position and is only in the list.');
    expect(container.querySelector('.leaflet-container')).toBeNull();
  });
});

describe('scale bar', () => {
  const area: L.LatLngBoundsLiteral = [
    [31, -82],
    [33, -78],
  ];
  /** Two maps of the same area: the one tells where the corners are, the other has marks there. */
  const bar = (marks: [number, number][]) => {
    const { container } = renderMap(
      <ChartMap bounds={area} padding={0} land={false}>
        <ScaleBar marks={marks} />
      </ChartMap>,
    );
    return container.querySelector<HTMLElement>('.scale-bar');
  };
  let left: [number, number];
  let right: [number, number];
  beforeEach(() => {
    const at = (map: L.Map, x: number): [number, number] => {
      const { lat, lng } = map.containerPointToLatLng([x, 400 - 45]);
      return [lat, lng];
    };
    function Corners() {
      const map = useMap();
      left = at(map, 80);
      right = at(map, 800 - 80);
      return null;
    }
    renderMap(
      <ChartMap bounds={area} padding={0} land={false}>
        <Corners />
      </ChartMap>,
    );
  });

  it('stands at the right, and at the left where it would lie on a ship', () => {
    expect(bar([])?.style.left).toBe('');
    expect(bar([right])?.style.left).toBe('44px');
  });

  it('stays at the right with ships on both sides', () => {
    expect(bar([left])?.style.left).toBe('');
    expect(bar([left, right])?.style.left).toBe('');
  });
});
