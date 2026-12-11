import { describe, expect, it } from 'vitest';
import type { MapProject } from './display';
import { isUnderConstruction, isUpcoming, splitPipeline } from './pipeline';

const project = (id: string, fields: MapProject = {}) => ({
  id,
  projectType: 'Solar',
  ...fields,
});

const ids = (projects: readonly { id: string }[]) => projects.map((p) => p.id);

describe('splitPipeline (D-61)', () => {
  it('counts a project as pipeline when its Technology / Project Type is Upcoming', () => {
    const { built, pipeline } = splitPipeline([
      project('built'),
      project('soon', { projectType: 'Upcoming' }),
    ]);
    expect(ids(built)).toEqual(['built']);
    expect(ids(pipeline)).toEqual(['soon']);
  });

  it("falls back to the old file's Under Construction while no project is Upcoming", () => {
    const { built, pipeline } = splitPipeline([
      project('running', { projectStatus: 'Operating' }),
      project('site', { projectStatus: 'Under Construction' }),
      project('website'),
    ]);
    expect(ids(built)).toEqual(['running', 'website']);
    expect(ids(pipeline)).toEqual(['site']);
  });

  it('ignores Project Status once a shown project is Upcoming, so an old status never hides a built plant', () => {
    const { built, pipeline } = splitPipeline([
      project('finished', { projectStatus: 'Under Construction' }),
      project('soon', { projectType: 'Upcoming' }),
    ]);
    expect(ids(built)).toEqual(['finished']);
    expect(ids(pipeline)).toEqual(['soon']);
  });

  it('keeps reading Project Status when the only Upcoming project is hidden or inactive', () => {
    const { pipeline } = splitPipeline([
      project('site', { projectStatus: 'Under Construction' }),
      project('gone', { projectType: 'Upcoming', hiddenAt: '2026-12-01' }),
      project('off', { projectType: 'Upcoming', active: false }),
    ]);
    expect(ids(pipeline)).toEqual(['site']);
  });

  it('leaves hidden and inactive projects out of the pipeline', () => {
    const { built, pipeline } = splitPipeline([
      project('gone', {
        projectStatus: 'Under Construction',
        hiddenAt: '2026-12-01',
      }),
      project('off', { projectStatus: 'Under Construction', active: false }),
    ]);
    expect(pipeline).toEqual([]);
    expect(ids(built)).toEqual(['gone', 'off']);
  });
});

describe('isUpcoming and isUnderConstruction', () => {
  it('match in any letter case and spacing', () => {
    expect(isUpcoming(' upcoming ')).toBe(true);
    expect(isUpcoming('UPCOMING')).toBe(true);
    expect(isUnderConstruction('under  construction')).toBe(true);
    expect(isUnderConstruction(' Under Construction')).toBe(true);
  });

  it('match nothing else', () => {
    expect(isUpcoming('Solar')).toBe(false);
    expect(isUpcoming(null)).toBe(false);
    expect(isUnderConstruction('Operating')).toBe(false);
    expect(isUnderConstruction(undefined)).toBe(false);
  });
});
