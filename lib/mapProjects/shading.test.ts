import { describe, expect, it } from 'vitest';
import { luminance } from '@/test/contrast';
import type { MapProject } from './display';
import type { StateOutlines } from './outlines';
import { countByState, SHADES, shadeFor } from './shading';

const shade = (count: number, most: number) => {
  const color = shadeFor(count, most);
  if (!color) throw new Error(`${count} of ${most} projects got no shade.`);
  return color;
};

const LIGHTEST = SHADES[SHADES.length - 1];

describe('shadeFor (AC-2.2, D-57)', () => {
  it('gives no shade to a state with no projects, so it keeps the base fill', () => {
    expect(shadeFor(0, 76)).toBeNull();
    expect(shadeFor(0, 0)).toBeNull();
  });

  it('gives the busiest state the lightest shade, whatever its count', () => {
    for (const most of [1, 2, 7, 76, 100, 400]) {
      expect(shadeFor(most, most)).toBe(LIGHTEST);
      if (most > 1) expect(shadeFor(most - 1, most)).not.toBe(LIGHTEST);
    }
  });

  it("splits today's range on a log scale, so the steps start at 1, 3, 6, 14, 32, and 76", () => {
    const starts = [1, 3, 6, 14, 32, 76];
    for (const [i, start] of starts.entries()) {
      expect(shadeFor(start, 76)).toBe(SHADES[i]);
      if (i > 0) expect(shadeFor(start - 1, 76)).toBe(SHADES[i - 1]);
    }
    // Arkansas's 43 take the second-lightest shade (AC-2.2).
    expect(shadeFor(43, 76)).toBe(SHADES[4]);
  });

  it('starts a step exactly at a whole power of the top count', () => {
    // 3 to the fifth is 243, so 3, 9, 27, and 81 each start a step. Rounding must not drop them.
    expect([1, 3, 9, 27, 81, 243].map((count) => shadeFor(count, 243))).toEqual(
      [...SHADES],
    );
    expect(shadeFor(2, 32)).toBe(SHADES[1]);
  });

  it('never makes a state darker than a state with fewer projects', () => {
    for (const most of [1, 2, 5, 13, 76, 150]) {
      for (let count = 1; count < most; count++) {
        expect(luminance(shade(count + 1, most))).toBeGreaterThanOrEqual(
          luminance(shade(count, most)),
        );
      }
    }
  });

  it('gives each step a lighter shade than the step before', () => {
    for (let i = 1; i < SHADES.length; i++) {
      expect(luminance(SHADES[i])).toBeGreaterThan(luminance(SHADES[i - 1]));
    }
  });
});

describe('countByState (FR-003)', () => {
  const square = (x0: number, x1: number) => [
    [x0, 0],
    [x1, 0],
    [x1, 1],
    [x0, 1],
    [x0, 0],
  ];
  const outlines = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { mask: true },
        geometry: { type: 'Polygon', coordinates: [square(-50, 50)] },
      },
      {
        type: 'Feature',
        properties: { name: 'Westland' },
        geometry: { type: 'Polygon', coordinates: [square(0, 1)] },
      },
      {
        type: 'Feature',
        properties: { name: 'Eastland' },
        geometry: { type: 'Polygon', coordinates: [square(1, 2)] },
      },
    ],
  } satisfies StateOutlines;

  const at = (lng: number, extra: Partial<MapProject> = {}): MapProject => ({
    projectType: 'Solar',
    location: { lat: 0.5, lng },
    ...extra,
  });

  it('counts plotted projects by the state their coordinates fall in', () => {
    const counts = countByState(outlines, [
      at(0.5, { projectType: 'Energy Efficiency' }),
      at(0.5, { projectType: 'BESS' }),
      at(1.5, { projectType: 'Solar + BESS' }),
      // The State field never decides the count.
      at(1.5, { state: 'Westland' }),
    ]);
    expect(Object.fromEntries(counts)).toEqual({ Westland: 2, Eastland: 2 });
  });

  it('leaves out projects the map does not plot', () => {
    const counts = countByState(outlines, [
      at(0.5),
      at(0.5, { active: false }),
      at(0.5, { hiddenAt: '2026-11-04T12:00:00Z' }),
      at(0.5, { projectType: 'Wind' }),
      at(0.5, { location: { lat: null, lng: 0.5 } }),
    ]);
    expect(Object.fromEntries(counts)).toEqual({ Westland: 1 });
  });

  it('counts nothing for a project outside every state', () => {
    expect(countByState(outlines, [at(20)]).size).toBe(0);
  });
});
