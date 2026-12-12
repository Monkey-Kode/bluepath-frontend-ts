// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { boundsOf, MAP_STATES, type StateOutlines } from './outlines';
import { stateShape } from './stateShape';

const readDetailed = (): StateOutlines =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL('./us-states-detailed.geojson', import.meta.url)),
      'utf8',
    ),
  );

const square = (west: number, south: number, east: number, north: number) => [
  [west, south],
  [east, south],
  [east, north],
  [west, north],
  [west, south],
];

/** Massachusetts as a two-degree square, and Hawaii as two islands. */
const outlines = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { mask: true },
      geometry: { type: 'Polygon', coordinates: [square(-180, -80, 180, 80)] },
    },
    {
      type: 'Feature',
      properties: { name: 'Massachusetts' },
      geometry: { type: 'Polygon', coordinates: [square(-72, 41, -70, 43)] },
    },
    {
      type: 'Feature',
      properties: { name: 'Hawaii' },
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [square(-160, 21, -159, 22)],
          [square(-156, 19, -155, 20)],
        ],
      },
    },
  ],
} satisfies StateOutlines;

const brockton = {
  city: 'Brockton',
  state: 'MA',
  location: { lat: 42, lng: -71 },
};

describe('stateShape (AC-5.3, D-62)', () => {
  it("draws the project's state with its longer side 200 units and a pin at the project", () => {
    const shape = stateShape(outlines, brockton);
    // At 42° north, a degree of longitude is cos(42°) ≈ 0.743 of a degree of latitude.
    expect(shape).toMatchObject({
      name: 'Massachusetts',
      place: 'Brockton, MA',
      width: 148.6,
      height: 200,
      pin: { x: 74.3, y: 100 },
    });
    expect(shape?.path).toBe('M0,200L148.6,200L148.6,0L0,0Z');
  });

  it('draws every island of a state with several polygons', () => {
    const shape = stateShape(outlines, {
      city: 'Hilo',
      state: 'HI',
      location: { lat: 19.5, lng: -155.5 },
    });
    expect(shape?.path.match(/M/g)).toHaveLength(2);
    expect(shape?.place).toBe('Hilo, HI');
  });

  it('finds the state by its State field without coordinates, and shows no pin', () => {
    expect(stateShape(outlines, { ...brockton, location: null })).toMatchObject(
      { name: 'Massachusetts', pin: null, place: 'Brockton, MA' },
    );
    // A pin outside every state also falls back to the State field.
    expect(
      stateShape(outlines, { ...brockton, location: { lat: 30, lng: -60 } }),
    ).toMatchObject({ name: 'Massachusetts', pin: null });
  });

  it('names the state alone without a city', () => {
    expect(stateShape(outlines, { ...brockton, city: ' ' })?.place).toBe(
      'Massachusetts',
    );
  });

  it('draws nothing for a state off the map or a project without a place', () => {
    expect(
      stateShape(outlines, { city: 'Anchorage', state: 'AK', location: null }),
    ).toBeNull();
    expect(
      stateShape(outlines, { city: null, state: null, location: null }),
    ).toBeNull();
  });

  it('draws Massachusetts from the detailed outlines, with Brockton inside it', () => {
    const shape = stateShape(readDetailed(), {
      ...brockton,
      location: { lat: 42.083, lng: -71.019 },
    });
    expect(shape?.name).toBe('Massachusetts');
    expect(shape?.width).toBe(200);
    const pin = shape?.pin;
    expect(pin?.x).toBeGreaterThan(0);
    expect(pin?.x).toBeLessThan(shape?.width ?? 0);
    expect(pin?.y).toBeGreaterThan(0);
    expect(pin?.y).toBeLessThan(shape?.height ?? 0);
  });

  it('keeps the coastline and the islands that the projects map simplifies away', () => {
    // The projects map's file gives Massachusetts 3 polygons and 52 points. That flattened Cape
    // Cod and dropped the Elizabeth Islands, so the drawing looked wrong (Dec 11).
    const path =
      stateShape(readDetailed(), { ...brockton, location: null })?.path ?? '';
    expect(path.match(/M/g)?.length).toBeGreaterThanOrEqual(20);
    expect(path.match(/L/g)?.length).toBeGreaterThanOrEqual(600);
  });
});

describe('the detailed outlines file', () => {
  it('holds each state on the map once, by its full name, and no mask', () => {
    const names = readDetailed().features.map(({ properties }) => properties);
    expect(names).toEqual(
      expect.arrayContaining(MAP_STATES.map(([, name]) => ({ name }))),
    );
    expect(names).toHaveLength(MAP_STATES.length);
  });

  it("holds only Hawaii's main islands, so a Hawaii drawing isn't mostly ocean", () => {
    // The Census file adds the Northwestern Hawaiian Islands, out to -178°. Kept, they squeezed
    // the main islands into the drawing's right fifth, under the pin (Dec 11).
    expect(boundsOf(readDetailed(), 'Hawaii')?.west).toBeGreaterThan(-161);
    const honolulu = stateShape(readDetailed(), {
      city: 'Honolulu',
      state: 'HI',
      location: { lat: 21.307, lng: -157.858 },
    });
    expect(honolulu).toMatchObject({ width: 200 });
    expect(honolulu?.height).toBeGreaterThan(120);
  });
});
