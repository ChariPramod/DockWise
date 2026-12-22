import { describe, expect, it } from 'vitest';
import { savannah } from '../../test/fixtures';
import { portArea, readChart, slugOf, type Anchorage, type MapFile, type Point } from './chart';

/** A square of land, 2 x 2 degrees, with a lake, cut off by the west edge of the file. */
const file: MapFile = {
  scale: 10,
  bounds: [-80, 30, -70, 40],
  cuts: [[-80, 30, -70, 40]],
  sources: ['Natural Earth', '<script>'],
  land: [
    [
      [-800, 320, 20, 0, 0, 20, -20, 0],
      [-795, 330, 5, 0, 0, 5],
    ],
  ],
};

describe('readChart', () => {
  it('adds up the steps of each ring', () => {
    const { land, bounds } = readChart(file);
    expect(land).toEqual([
      [
        [
          [32, -80],
          [32, -78],
          [34, -78],
          [34, -80],
        ],
        [
          [33, -79.5],
          [33, -79],
          [33.5, -79],
        ],
      ],
    ]);
    expect(bounds).toEqual([
      [30, -80],
      [40, -70],
    ]);
  });

  it('draws no coast where the land was cut', () => {
    const { coast } = readChart(file);
    // the square is open on its west side, the lake is closed
    expect(coast).toEqual([
      [
        [32, -80],
        [32, -78],
        [34, -78],
        [34, -80],
      ],
      [
        [33, -79.5],
        [33, -79],
        [33.5, -79],
        [33, -79.5],
      ],
    ]);
  });

  it('credits the sources it knows, and nothing else from the file', () => {
    const { credit } = readChart(file);
    expect(credit).toBe('Coast: <a href="https://www.naturalearthdata.com/">Natural Earth</a>');
  });

  it('says so when no anchorage is charted', () => {
    expect(readChart(file).anchorages).toEqual([]);
    const ring = [-790, 310, 5, 0, 0, 5];
    const { anchorages } = readChart({ ...file, anchorages: [{ name: 'Anchorage A', rings: [[ring]] }] });
    expect(anchorages.map((a) => a.name)).toEqual(['Anchorage A']);
  });
});

describe('portArea', () => {
  const square = (name: string, lat: number, lon: number, size = 0.1): Anchorage => ({
    name,
    shape: [
      [
        [
          [lat, lon],
          [lat, lon + size],
          [lat + size, lon + size],
          [lat + size, lon],
        ],
      ],
    ],
  });
  const port: Point = [30, -90];
  const size = (bounds: unknown) => {
    const [[south, west], [north, east]] = bounds as [Point, Point];
    const width = (east - west) * Math.cos((((south + north) / 2) * Math.PI) / 180);
    return { miles: (north - south) * 60, ratio: (north - south) / width, south, west, north, east };
  };

  it('is at least 12 nautical miles high, for a port with nothing around it', () => {
    const { bounds, anchorages } = portArea([port], { anchorages: [] });
    expect(size(bounds).miles).toBeCloseTo(12);
    expect(size(bounds).ratio).toBeCloseTo(0.9);
    expect(anchorages).toEqual([]);
  });

  it('holds the ships and the anchorages near them, with room on each side, and not those far away', () => {
    const ship: Point = [29.4, -89.8];
    const near = square('near', 29.2, -89.7);
    const far = square('far', 31.5, -90);
    const { bounds, anchorages } = portArea([port, ship], { anchorages: [near, far] });
    const box = size(bounds);
    expect(box.south).toBeCloseTo(29.2 - 0.04);
    expect(box.north).toBeCloseTo(30 + 0.04);
    expect(box.west).toBeLessThan(-90);
    expect(box.east).toBeGreaterThan(-89.6);
    expect(box.ratio).toBeCloseTo(0.9);
    expect(anchorages?.map((a) => a.name)).toEqual(['near']);
  });

  it('is not too flat when the ships lie along a line of latitude', () => {
    expect(size(portArea([port, [30, -88]]).bounds).ratio).toBeCloseTo(0.7);
  });

  it('does not claim to know the anchorages before the file is there', () => {
    expect(portArea([port]).anchorages).toBeUndefined();
  });
});

describe('slugOf', () => {
  it('makes the slug the API uses', () => {
    expect(slugOf(savannah.port)).toBe(savannah.slug);
    expect(slugOf('Los Angeles-Long Beach')).toBe('los-angeles-long-beach');
    expect(slugOf('Sydney, NS (Canada)')).toBe('sydney-ns-canada');
  });
});
