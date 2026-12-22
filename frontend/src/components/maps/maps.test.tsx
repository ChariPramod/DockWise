import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { aberdeen, albany, charleston, savannah } from '../../test/fixtures';
import { markerDiameter } from './markers';
import { PortMap } from './PortMap';
import { VesselMap } from './VesselMap';

// Leaflet sizes the map from its container, which jsdom reports as 0 × 0.
const sizes = ['clientWidth', 'clientHeight'] as const;
const saved = sizes.map((key) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, key));
beforeAll(() => {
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

describe('map tiles', () => {
  afterEach(() => vi.unstubAllEnvs());

  function firstTile() {
    const { container } = render(
      <MemoryRouter>
        <PortMap ports={[savannah]} fitToPorts={false} />
      </MemoryRouter>,
    );
    return {
      src: container.querySelector<HTMLImageElement>('img.leaflet-tile')?.src ?? '',
      credit: container.querySelector('.leaflet-control-attribution')?.textContent ?? '',
    };
  }

  it('come from a source that needs no key', () => {
    vi.stubEnv('VITE_TILE_URL', '');
    const { src, credit } = firstTile();
    expect(src).toMatch(/^https:\/\/basemap\.nationalmap\.gov\/.+\/tile\/\d+\/\d+\/\d+$/);
    expect(credit).toContain('USGS National Map');
  });

  it('can come from another source, with its own credit', () => {
    vi.stubEnv('VITE_TILE_URL', 'https://tiles.example.org/{z}/{x}/{y}.png');
    vi.stubEnv('VITE_TILE_ATTRIBUTION', 'Example tiles');
    const { src, credit } = firstTile();
    expect(src).toMatch(/^https:\/\/tiles\.example\.org\/\d+\/\d+\/\d+\.png$/);
    expect(credit).toContain('Example tiles');
    expect(credit).not.toContain('USGS');
  });
});

describe('PortMap', () => {
  it('draws one keyboard-focusable, named marker per located port', () => {
    const { container } = render(
      <MemoryRouter>
        <PortMap ports={[savannah, charleston, aberdeen, albany]} fitToPorts={false} tableId="ports-table" />
      </MemoryRouter>,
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
    expect(container.querySelector('.leaflet-control-attribution')).toHaveTextContent('USGS National Map');
  });

  it('opens a popup with the figures and a link to the port page', async () => {
    const { container } = render(
      <MemoryRouter>
        <PortMap ports={[savannah, charleston]} fitToPorts={false} />
      </MemoryRouter>,
    );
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
    render(
      <MemoryRouter>
        <PortMap ports={[savannah, honolulu]} fitToPorts={false} />
      </MemoryRouter>,
    );
    const group = screen.getByRole('group', { name: 'Map area' });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Lower 48', 'Hawaii']);
  });
});

describe('VesselMap', () => {
  it('draws ships with positions, leaving keyboard users to the table', () => {
    const { container } = render(
      <VesselMap
        label="Ships at Savannah"
        vessels={[
          { mmsi: 1, name: 'APL SENTOSA', class: 'cargo', length_m: 369, state: 'waiting', port: 'Savannah', lat: 31.96, lon: -80.29 },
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
    const { container } = render(<VesselMap label="Ships" vessels={[]} />);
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
