import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import L from 'leaflet';
import type { ReactElement } from 'react';
import { useMap } from 'react-leaflet';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vessel } from '../../api/types';
import { aberdeen, albany, charleston, savannah } from '../../test/fixtures';
import { jsonResponse } from '../../test/http';
import { ChartMap } from './BaseMap';
import { usePortArea, type MapFile } from './chart';
import { markerDiameter } from './portMarkers';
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

function markers(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>('.leaflet-marker-icon'));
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

  it('is our own land for the national map, with its credit and without tiles', async () => {
    const { container, credit, fetched } = renderMap(<PortMap ports={[savannah]} fitToPorts={false} />, { '/maps/us.json': outline });
    await waitFor(() => expect(container.querySelector('path.chart-land')).not.toBeNull());
    expect(container.querySelector('path.chart-coast')).not.toBeNull();
    expect(container.querySelector('path.chart-anchorage')).toBeNull();
    expect(container.querySelector('img.leaflet-tile')).toBeNull();
    expect(credit()).toContain('Coast: US Census Bureau, Natural Earth');
    expect(fetched()).toEqual(['/maps/us.json']);
  });

  it('is the surroundings of the port for ships, with the charted anchorages below the land', async () => {
    const { container, credit, fetched } = renderMap(<VesselMap label="Ships" port="savannah" vessels={[waitingShip]} />, {
      '/maps/ports/savannah.json': { ...outline, anchorages: [anchorage] },
    });
    await waitFor(() => expect(container.querySelector('path.chart-anchorage')).not.toBeNull());
    expect(container.querySelector('path.chart-land')).not.toBeNull();
    const zIndex = (pane: string) => Number(container.querySelector<HTMLElement>(`.leaflet-${pane}-pane`)?.style.zIndex);
    expect(zIndex('anchorages')).toBeLessThan(zIndex('land'));
    expect(credit()).toContain('Anchorages: NOAA');
    expect(fetched()).toEqual(['/maps/ports/savannah.json']);
  });

  it('takes the port from the ships when it is not given', async () => {
    const ship = { ...waitingShip, port: 'Los Angeles-Long Beach' };
    const { fetched, settled } = renderMap(<VesselMap label="Ships" vessels={[ship]} />);
    await settled();
    expect(fetched()).toEqual(['/maps/ports/los-angeles-long-beach.json']);
  });

  it.each([
    ['is missing', undefined],
    ['is the index page of the app', '<!doctype html><title>DockWise</title>'],
    ['is not a map', { hello: 'world' }],
  ])('stays plain water with its marks when the file %s', async (_, body) => {
    const files = body === undefined ? {} : { '/maps/ports/savannah.json': body };
    const { container, credit, settled, fetched } = renderMap(<VesselMap label="Ships" port="savannah" vessels={[waitingShip]} />, files);
    expect(markers(container)).toHaveLength(1);
    await settled();
    expect(fetched()).toHaveLength(1);
    expect(markers(container)).toHaveLength(1);
    expect(container.querySelector('path')).toBeNull();
    expect(credit()).not.toContain('Coast');
    expect(container).not.toHaveTextContent(/error|fail|wrong/i);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('gives way to tiles from VITE_TILE_URL, with their own credit', () => {
    vi.stubEnv('VITE_TILE_URL', 'https://tiles.example.org/{z}/{x}/{y}.png');
    vi.stubEnv('VITE_TILE_ATTRIBUTION', 'Example tiles');
    const { container, credit, fetched } = renderMap(<PortMap ports={[savannah]} fitToPorts={false} />, { '/maps/us.json': outline });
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
    const { container, credit } = renderMap(<VesselMap label="Ships" port="savannah" vessels={[waitingShip]} />, {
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

describe('PortMap', () => {
  it('draws one keyboard-focusable, named marker per located port', () => {
    const { container } = renderMap(
      <PortMap ports={[savannah, charleston, aberdeen, albany]} fitToPorts={false} tableId="ports-table" />,
    );
    const icons = markers(container);
    expect(icons).toHaveLength(4);
    for (const icon of icons) {
      expect(icon).toHaveAttribute('tabindex', '0');
      expect(icon).toHaveAttribute('role', 'button');
    }
    const titles = icons.map((i) => i.getAttribute('title'));
    expect(titles).toContain('Charleston: 5.5 ships waiting, status High');
    expect(titles).toContain('Albany: no figure for ships waiting, status No status');
    expect(screen.getByRole('link', { name: 'Skip map: same figures in the table' })).toHaveAttribute('href', '#ports-table');
    expect(screen.getByRole('list', { name: 'Marker shape and colour: status' })).toHaveTextContent('No figure');
  });

  it('opens a popup with the figures and a link to the port page', async () => {
    const { container } = renderMap(<PortMap ports={[savannah, charleston]} fitToPorts={false} />);
    const icon = markers(container).find((i) => i.getAttribute('title')?.startsWith('Savannah'));
    expect(icon).toBeDefined();
    fireEvent.click(icon as HTMLElement);
    const popup = await waitFor(() => {
      const el = container.querySelector<HTMLElement>('.leaflet-popup');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(within(popup).getByRole('link', { name: 'Savannah' })).toHaveAttribute('href', '/ports/savannah');
    expect(popup).toHaveTextContent('Normal');
    expect(popup).toHaveTextContent('9.8');
    expect(popup).toHaveTextContent('−14%');
  });

  it('offers Hawaii and Alaska views only when those regions have ports', () => {
    const honolulu = { ...savannah, port: 'Honolulu', key: 'Honolulu', slug: 'honolulu', region: 'Hawaii', lat: 21.3, lon: -157.87 };
    renderMap(<PortMap ports={[savannah, honolulu]} fitToPorts={false} />);
    const group = screen.getByRole('group', { name: 'Map area' });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Lower 48', 'Hawaii']);
  });
});

describe('VesselMap', () => {
  it('draws ships with positions, leaving keyboard users to the table', () => {
    const { container } = renderMap(
      <VesselMap
        label="Ships at Savannah"
        vessels={[
          waitingShip,
          { mmsi: 2, name: null, class: 'tanker', length_m: null, state: 'berth', port: 'Savannah', lat: 32.08, lon: -81.06 },
          { mmsi: 3, name: 'NO FIX', class: 'cargo', length_m: 200, state: 'waiting', port: 'Savannah', lat: null, lon: null },
        ]}
      />,
    );
    const icons = markers(container);
    expect(icons).toHaveLength(2);
    expect(icons.map((i) => i.getAttribute('title'))).toEqual(['APL SENTOSA: waiting', 'Unnamed vessel: at berth']);
    expect(icons[0]).not.toHaveAttribute('tabindex');
  });

  it('renders nothing when no ship has a position', () => {
    const { container } = renderMap(<VesselMap label="Ships" vessels={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('markerDiameter', () => {
  it('grows with the square root of ships waiting and has a size for missing figures', () => {
    expect(markerDiameter(0)).toBe(10);
    expect(markerDiameter(1)).toBe(16);
    expect(markerDiameter(9)).toBe(28);
    expect(markerDiameter(null)).toBe(12);
  });
});
