// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HAWAII_FRAME, insetOutlines, toInset } from './inset';
import { LOWER_48 } from './mapLayer';
import {
  contains,
  type OutlineFeature,
  type StateOutlines,
  stateAt,
} from './outlines';

const real: StateOutlines = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL('../../public/maps/us-states.geojson', import.meta.url),
    ),
    'utf8',
  ),
);
const drawn = insetOutlines(real);

const places = {
  honolulu: { lat: 21.31, lng: -157.81 },
  hilo: { lat: 19.72, lng: -155.08 },
  lihue: { lat: 21.98, lng: -159.37 },
  sanDiego: { lat: 32.72, lng: -117.16 },
  keyWest: { lat: 24.55, lng: -81.8 },
  seattle: { lat: 47.6, lng: -122.3 },
};

const inFrame = ({ lat, lng }: google.maps.LatLngLiteral) =>
  lat >= HAWAII_FRAME.south &&
  lat <= HAWAII_FRAME.north &&
  lng >= HAWAII_FRAME.west &&
  lng <= HAWAII_FRAME.east;

const pointsOf = (feature: OutlineFeature) =>
  (feature.geometry.type === 'Polygon'
    ? [feature.geometry.coordinates]
    : feature.geometry.coordinates
  )
    .flat(2)
    .map(([lng, lat]) => ({ lat, lng }));

const named = (outlines: StateOutlines, name: string) => {
  const feature = outlines.features.find((f) => f.properties.name === name);
  if (!feature) throw new Error(`No outline is named ${name}.`);
  return feature;
};

describe('toInset (AC-2.10, D-55)', () => {
  it('moves a point in Hawaii into the frame', () => {
    for (const point of [places.honolulu, places.hilo, places.lihue]) {
      expect(inFrame(toInset(point))).toBe(true);
    }
  });

  it('keeps the islands in their places relative to one another', () => {
    const honolulu = toInset(places.honolulu);
    const hilo = toInset(places.hilo);
    const lihue = toInset(places.lihue);
    expect(hilo.lat).toBeLessThan(honolulu.lat);
    expect(hilo.lng).toBeGreaterThan(honolulu.lng);
    expect(lihue.lng).toBeLessThan(honolulu.lng);
  });

  it('leaves every other point where it is', () => {
    for (const point of [places.sanDiego, places.keyWest, places.seattle]) {
      expect(toInset(point)).toBe(point);
    }
  });
});

describe('the inset frame (AC-2.10, D-55)', () => {
  it('sits inside the first view, so Hawaii shows without zooming out', () => {
    expect(HAWAII_FRAME.south).toBeGreaterThanOrEqual(LOWER_48.south);
    expect(HAWAII_FRAME.west).toBeGreaterThanOrEqual(LOWER_48.west);
    expect(HAWAII_FRAME.north).toBeLessThanOrEqual(LOWER_48.north);
    expect(HAWAII_FRAME.east).toBeLessThanOrEqual(LOWER_48.east);
  });

  it('touches no other state', () => {
    for (const feature of real.features) {
      if (feature.properties.mask || feature.properties.name === 'Hawaii')
        continue;
      expect(
        pointsOf(feature).some(inFrame),
        `${feature.properties.name} reaches into the frame`,
      ).toBe(false);
    }
  });
});

describe('insetOutlines (AC-2.10, D-55)', () => {
  it('moves all of Hawaii into the frame, under its own name', () => {
    const hawaii = named(drawn, 'Hawaii');
    expect(pointsOf(named(real, 'Hawaii')).length).toBeGreaterThan(0);
    expect(pointsOf(hawaii).every(inFrame)).toBe(true);
    expect(pointsOf(hawaii)).toHaveLength(
      pointsOf(named(real, 'Hawaii')).length,
    );
    expect(hawaii.properties.inset).toBe(true);
  });

  it('places a moved pin inside the moved outline', () => {
    expect(stateAt(drawn, toInset(places.honolulu))).toBe('Hawaii');
    expect(stateAt(drawn, toInset(places.hilo))).toBe('Hawaii');
  });

  it("masks Hawaii's real spot", () => {
    const masks = drawn.features.filter((f) => f.properties.mask);
    for (const point of [places.honolulu, places.hilo, places.lihue]) {
      expect(stateAt(drawn, point)).toBeNull();
      expect(masks.some((mask) => contains(mask.geometry, point))).toBe(true);
    }
  });

  it('adds one frame around the inset', () => {
    const frames = drawn.features.filter((f) => f.properties.frame);
    expect(frames).toHaveLength(1);
    const corners = pointsOf(frames[0]);
    expect(Math.min(...corners.map((p) => p.lat))).toBe(HAWAII_FRAME.south);
    expect(Math.max(...corners.map((p) => p.lat))).toBe(HAWAII_FRAME.north);
    expect(Math.min(...corners.map((p) => p.lng))).toBe(HAWAII_FRAME.west);
    expect(Math.max(...corners.map((p) => p.lng))).toBe(HAWAII_FRAME.east);
  });

  it('keeps every other state as it is', () => {
    for (const name of ['California', 'Texas', 'Maine']) {
      expect(named(drawn, name)).toBe(named(real, name));
    }
  });

  it('leaves outlines without Hawaii alone', () => {
    const noHawaii: StateOutlines = {
      ...real,
      features: real.features.filter((f) => f.properties.name !== 'Hawaii'),
    };
    expect(insetOutlines(noHawaii)).toBe(noHawaii);
  });
});
