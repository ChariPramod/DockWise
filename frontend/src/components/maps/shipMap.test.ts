import { describe, expect, it } from 'vitest';
import type { Point } from './chart';
import { formatMinutes, gridStep, multiples, scaleBar } from './graticule';
import { isOnLand, metresInland } from './land';
import { PLACES } from './places';
import { nameSpot } from './portName';
import { formatWaited, hasEstimates, shipTitle, whyNoEstimate } from './shipWords';

describe('the grid', () => {
  it('has a label every 20 minutes, and closer when fewer than two would show', () => {
    expect(gridStep({ south: 28.93, north: 29.86, west: -95.47, east: -94.22 })).toEqual({ label: 20, tick: 5 });
    expect(gridStep({ south: 47.48, north: 47.68, west: -122.62, east: -122.3 })).toEqual({ label: 5, tick: 1 });
    expect(gridStep({ south: 47.5, north: 47.53, west: -122.35, east: -122.3 })).toEqual({ label: 1, tick: 1 });
  });

  it('counts from the equator and Greenwich, also south and west of them', () => {
    expect(multiples(-41, 21, 20)).toEqual([-40, -20, -0, 20].map((n) => expect.closeTo(n)));
    expect(formatMinutes(1780, 'lat')).toBe('29°40′N');
    expect(formatMinutes(-5700, 'lon')).toBe('95°00′W');
  });

  it('takes the longest scale under a quarter of the width', () => {
    // Houston in a map 888px wide: 1.2482 degrees of longitude.
    const zoom = Math.log2((888 / 1.2482) * (360 / 256));
    const { miles, px } = scaleBar(29.4, zoom, 888);
    expect(miles).toBe(10);
    expect(px).toBeCloseTo(136, 0);
    expect(scaleBar(29.4, zoom - 1, 888).miles).toBe(20);
    expect(scaleBar(29.4, zoom + 1, 888).miles).toBe(5);
  });

  it('can take more of a narrow map', () => {
    const zoom = Math.log2((390 / 0.72) * (360 / 256));
    expect(scaleBar(29.4, zoom, 390).miles).toBe(5);
    expect(scaleBar(29.4, zoom, 390, 1 / 3).miles).toBe(10);
  });
});

describe('isOnLand', () => {
  const square = (from: number, to: number): Point[] => [[from, from], [from, to], [to, to], [to, from]];
  const land = [[square(0, 10), square(4, 6)], [square(20, 30)]];

  it('knows land, water and a lake in the land', () => {
    expect(isOnLand([2, 2], land)).toBe(true);
    expect(isOnLand([25, 25], land)).toBe(true);
    expect(isOnLand([5, 5], land)).toBe(false);
    expect(isOnLand([15, 15], land)).toBe(false);
    expect(isOnLand([2, 2], [])).toBe(false);
  });

  it('knows how far the water is, that of a lake too', () => {
    const degree = 111_320;
    expect(metresInland([15, 15], land)).toBe(0);
    expect(metresInland([5, 5], land)).toBe(0);
    expect(metresInland([2, 0.01], land)).toBeCloseTo(0.01 * degree * Math.cos((2 * Math.PI) / 180), 0);
    expect(metresInland([3.99, 5], land)).toBeCloseTo(0.01 * degree, 0);
    // The side from the last point of a ring to its first.
    expect(metresInland([0.01, 5], land)).toBeCloseTo(0.01 * degree, 0);
  });
});

describe('nameSpot', () => {
  const place = {
    at: { x: 200, y: 200 },
    text: { width: 60, height: 16 },
    map: { width: 400, height: 400 },
    marks: [],
    taken: [],
    onLand: () => true,
  };

  it('stands beside the port, with the room to spare', () => {
    expect(nameSpot(place)).toEqual({ dx: 38, dy: 0, onWater: false });
  });

  it('goes around ships, and to land if there is some near', () => {
    const marks = [{ x: 230, y: 200 }];
    expect(nameSpot({ ...place, marks })).toEqual({ dx: -38, dy: 0, onWater: false });
    // Land only above the port.
    const spot = nameSpot({ ...place, onLand: (_, y) => y < 190 });
    expect(spot?.dy).toBeLessThan(-10);
    expect(spot?.onWater).toBe(false);
    expect(nameSpot({ ...place, onLand: () => false })?.onWater).toBe(true);
  });

  it('stays on the map and out of its corners', () => {
    const corner = nameSpot({ ...place, at: { x: 390, y: 200 } });
    expect((corner?.dx ?? 0) + 390 + 30).toBeLessThanOrEqual(392);
    const taken = [{ left: 200, top: 0, right: 400, bottom: 400 }];
    expect((nameSpot({ ...place, taken })?.dx ?? 0) + 200 + 30).toBeLessThanOrEqual(200);
    expect(nameSpot({ ...place, at: { x: -5, y: 200 } })).toBeNull();
    expect(nameSpot({ ...place, text: { width: 500, height: 16 } })).toBeNull();
  });
});

describe('names placed by hand', () => {
  it.each(Object.entries(PLACES))('stand inside the area of %s', (_, places) => {
    const [[south, west], [north, east]] = places!.bounds as [[number, number], [number, number]];
    for (const { lat, lon } of places!.names) {
      expect(lat).toBeGreaterThan(south);
      expect(lat).toBeLessThan(north);
      expect(lon).toBeGreaterThan(west);
      expect(lon).toBeLessThan(east);
    }
  });
});

describe('a ship in words', () => {
  it('is its kind and its length', () => {
    expect(shipTitle({ class: 'tanker', length_m: 180 })).toBe('Tanker, 180 m');
    expect(shipTitle({ class: 'cargo', length_m: null })).toBe('Cargo ship');
    expect(shipTitle({ class: 'tug', length_m: 30 })).toBe('Tug, 30 m');
    expect(formatWaited(1)).toBe('1 hour');
    expect(formatWaited(0)).toBe('0 hours');
    expect(formatWaited(null)).toBeNull();
  });

  it('has the reason for a missing chance in plain words, with the figure of the API', () => {
    expect(whyNoEstimate('waited 400 h; the model covers the first 240 h of a wait')).toBe(
      'Waited too long to judge. The estimate covers only the first 240 hours of a wait.',
    );
    expect(whyNoEstimate('waited 400 h')).toBe('Waited too long to judge.');
    expect(whyNoEstimate('waiting again after a berth; the model covers less')).toMatch(/^Waiting again after a berth\. /);
    expect(whyNoEstimate('not a class the model knows; only cargo')).toBe('Not a class the model knows.');
    expect(whyNoEstimate(null)).toBe('No estimate for this ship.');
  });

  it('speaks of chances only when the snapshot has some', () => {
    const ship = { mmsi: 1, name: null, class: 'cargo', length_m: null, state: 'waiting', port: 'Savannah', lat: 1, lon: 1 };
    expect(hasEstimates([ship, { ...ship, p_berth_24h: null }])).toBe(false);
    expect(hasEstimates([ship, { ...ship, p_berth_24h: 0 }])).toBe(true);
  });
});
