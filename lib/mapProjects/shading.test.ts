import { describe, expect, it } from 'vitest';
import { contrast, luminance } from '@/test/contrast';
import type { MapProject } from './display';
import type { StateOutlines } from './outlines';
import {
  BASE_LAND,
  countByState,
  KEY_STEPS,
  PIPELINE_SHADE,
  pipelineStates,
  hasPurpleState,
  purpleStates,
  SHADES,
  shadeFor,
} from './shading';

const shade = (count: number, most: number) => {
  const color = shadeFor(count, most);
  if (!color) throw new Error(`${count} of ${most} projects got no shade.`);
  return color;
};

const DARKEST = SHADES[SHADES.length - 1];

describe('shadeFor (AC-2.2, D-57, D-60)', () => {
  it('gives no shade to a state with no projects, so it keeps the base fill', () => {
    expect(shadeFor(0, 76)).toBeNull();
    expect(shadeFor(0, 0)).toBeNull();
  });

  it('gives the busiest state the darkest shade, whatever its count', () => {
    for (const most of [1, 2, 7, 76, 100, 400]) {
      expect(shadeFor(most, most)).toBe(DARKEST);
      if (most > 1) expect(shadeFor(most - 1, most)).not.toBe(DARKEST);
    }
  });

  it("splits today's range on a log scale, so the steps start at 1, 3, 6, 14, 32, and 76", () => {
    const starts = [1, 3, 6, 14, 32, 76];
    for (const [i, start] of starts.entries()) {
      expect(shadeFor(start, 76)).toBe(SHADES[i]);
      if (i > 0) expect(shadeFor(start - 1, 76)).toBe(SHADES[i - 1]);
    }
    // Arkansas's 43 take the second-darkest shade (AC-2.2).
    expect(shadeFor(43, 76)).toBe(SHADES[4]);
  });

  it('starts a step exactly at a whole power of the top count', () => {
    // 3 to the fifth is 243, so 3, 9, 27, and 81 each start a step. Rounding must not drop them.
    expect([1, 3, 9, 27, 81, 243].map((count) => shadeFor(count, 243))).toEqual(
      [...SHADES],
    );
    expect(shadeFor(2, 32)).toBe(SHADES[1]);
  });

  it('never makes a state lighter than a state with fewer projects', () => {
    for (const most of [1, 2, 5, 13, 76, 150]) {
      for (let count = 1; count < most; count++) {
        expect(luminance(shade(count + 1, most))).toBeLessThanOrEqual(
          luminance(shade(count, most)),
        );
      }
    }
  });

  it('gives each step a darker shade than the step before', () => {
    for (let i = 1; i < SHADES.length; i++) {
      expect(luminance(SHADES[i])).toBeLessThan(luminance(SHADES[i - 1]));
    }
  });

  it('starts clearly darker than the base land, so a state with one project never looks empty', () => {
    expect(luminance(SHADES[0])).toBeLessThan(luminance(BASE_LAND));
    expect(contrast(SHADES[0], BASE_LAND)).toBeGreaterThanOrEqual(1.25);
  });
});

describe('KEY_STEPS (AC-2.2, D-60)', () => {
  it('runs from the base land, for no projects, through every shade', () => {
    expect(KEY_STEPS).toEqual([BASE_LAND, ...SHADES]);
  });
});

describe('PIPELINE_SHADE (D-61)', () => {
  it('stands clearly apart from the base land, so a pipeline state never looks empty', () => {
    expect(contrast(PIPELINE_SHADE, BASE_LAND)).toBeGreaterThanOrEqual(1.25);
  });
});

describe('countByState and pipelineStates (FR-003, D-61)', () => {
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
      {
        type: 'Feature',
        properties: { name: 'New York' },
        geometry: { type: 'Polygon', coordinates: [square(2, 3)] },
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

  it("finds each pipeline project's state by its coordinates, as the counts do", () => {
    const states = pipelineStates(outlines, [
      at(0.5, { projectType: 'Upcoming' }),
      at(0.6, { state: 'Eastland' }),
    ]);
    expect([...states]).toEqual(['Westland']);
  });

  it("falls back to a pipeline project's State field, as a code or a name, when it has no coordinates", () => {
    const states = pipelineStates(outlines, [
      at(0, { location: null, state: 'NY' }),
      at(0, { location: { lat: null, lng: null }, state: ' Eastland ' }),
    ]);
    expect([...states].sort()).toEqual(['Eastland', 'New York']);
  });

  it('turns purple only the pipeline states where nothing is built (D-61)', () => {
    const purple = purpleStates(
      outlines,
      [at(0.5)],
      [
        at(0.5, { projectType: 'Upcoming' }),
        at(1.5, { projectType: 'Upcoming' }),
      ],
    );
    expect([...purple]).toEqual(['Eastland']);
  });

  it('tells whether any state turns purple, which lists Upcoming in the legend (D-61)', () => {
    const upcoming = (lng: number) =>
      at(lng, { projectStatus: 'Under Construction' });
    expect(hasPurpleState(outlines, [at(0.5), upcoming(1.5)])).toBe(true);
    // Westland has a built project, so it keeps its blue shade.
    expect(hasPurpleState(outlines, [at(0.5), upcoming(0.6)])).toBe(false);
    expect(hasPurpleState(outlines, [at(0.5), at(1.5)])).toBe(false);
  });

  it('finds no state for a pipeline project outside every state or without a place', () => {
    const states = pipelineStates(outlines, [
      at(20),
      at(0, { location: null }),
      at(0, { location: null, state: 'Atlantis' }),
    ]);
    expect(states.size).toBe(0);
  });
});
