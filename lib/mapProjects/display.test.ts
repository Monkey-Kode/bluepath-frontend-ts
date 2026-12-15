import { describe, expect, it } from 'vitest';
import {
  displayName,
  isPlotted,
  isShown,
  labelOf,
  locationOf,
  panelOf,
} from './display';

const project = {
  plantName: 'Newton High School',
  projectName: 'Newton Public Schools',
  title: 'Newton Public Schools',
  projectType: 'Solar',
  projectStatus: 'Operating',
  active: true,
  hiddenAt: null,
  location: { lat: 42.33, lng: -71.21 },
  city: 'Newton',
  state: 'Massachusetts',
  entity: ['K-12 '],
  financing: ['PPA'],
  size: 1234567,
  technologies: ['Solar'],
  sizeMw: 1.5092,
  financingAmount: 1250000,
};

describe('isPlotted (AC-2.1, AC-4.5)', () => {
  it('plots an active, located, categorized project that is not hidden', () => {
    expect(isPlotted(project)).toBe(true);
  });

  it.each([null, undefined])('plots a project whose Active is %s', (active) => {
    expect(isPlotted({ ...project, active })).toBe(true);
  });

  it('skips an inactive project', () => {
    expect(isPlotted({ ...project, active: false })).toBe(false);
  });

  it('never plots a hidden project', () => {
    expect(isPlotted({ ...project, hiddenAt: '2026-11-04T12:00:00Z' })).toBe(
      false,
    );
  });

  it.each([
    [null],
    [{ lat: null, lng: -71.21 }],
    [{ lat: 42.33 }],
    [{ lat: Number.NaN, lng: -71.21 }],
  ])('skips a project located at %j', (location) => {
    expect(isPlotted({ ...project, location })).toBe(false);
  });

  it('skips a project without a category', () => {
    expect(isPlotted({ ...project, projectType: 'Wind' })).toBe(false);
  });
});

describe('isShown (AC-4.5)', () => {
  it('shows an active project without a location or category', () => {
    expect(isShown({ ...project, location: null, projectType: 'Wind' })).toBe(
      true,
    );
  });

  it('hides an inactive project', () => {
    expect(isShown({ ...project, active: false })).toBe(false);
  });

  it('hides a hidden project', () => {
    expect(isShown({ ...project, hiddenAt: '2026-11-04T12:00:00Z' })).toBe(
      false,
    );
  });
});

describe('displayName', () => {
  it('uses the Plant Name first', () => {
    expect(displayName(project)).toBe('Newton High School');
  });

  it('falls back to the Project Name when the Plant Name is blank', () => {
    expect(displayName({ ...project, plantName: '  ' })).toBe(
      'Newton Public Schools',
    );
  });

  it('falls back to the old title for a website-only project', () => {
    expect(
      displayName({
        plantName: null,
        projectName: null,
        title: ' Fort Smith ',
      }),
    ).toBe('Fort Smith');
  });

  it('gives an empty name when every name is blank', () => {
    expect(displayName({})).toBe('');
  });
});

describe('locationOf', () => {
  it('joins the city and the full state name', () => {
    expect(locationOf({ city: 'Newton', state: 'MA' })).toBe(
      'Newton, Massachusetts',
    );
  });

  it('gives the state alone when the city is blank', () => {
    expect(locationOf({ city: ' ', state: 'Arkansas' })).toBe('Arkansas');
  });

  it('gives no location when both are blank', () => {
    expect(locationOf({ city: null, state: '' })).toBeNull();
  });
});

describe('labelOf (AC-2.8, AC-9.2, D-56)', () => {
  it('leads with the entity type, then gives the category and the place', () => {
    expect(labelOf(project)).toEqual({
      lead: 'K-12',
      category: 'Solar',
      place: 'Newton, Massachusetts',
    });
  });

  it('leads with the category when the project has no entity type, and gives it once', () => {
    for (const entity of [null, [], [' ', null]]) {
      expect(labelOf({ ...project, entity })).toEqual({
        lead: 'Solar',
        category: null,
        place: 'Newton, Massachusetts',
      });
    }
  });

  it('gives each entity type once', () => {
    expect(
      labelOf({
        ...project,
        entity: ['School District', ' School  District ', 'Municipal'],
      }).lead,
    ).toBe('School District, Municipal');
  });

  it('never gives a name', () => {
    expect(Object.values(labelOf(project))).not.toContain(displayName(project));
    expect(JSON.stringify(labelOf(project))).not.toMatch(
      /Newton (High|Public)/,
    );
  });
});

describe('panelOf (AC-2.4, G2, D-56, D-59)', () => {
  // Status and the website's old Technologies and Financing Type stay off. Financing prefers
  // BlueIQ's amount to the website's Size ($).
  it("leads with the entity type, then shows BlueIQ's fields in order", () => {
    expect(panelOf(project)).toEqual({
      lead: 'K-12',
      category: 'solar',
      fields: [
        { label: 'Category', value: 'Solar' },
        { label: 'Location', value: 'Newton, Massachusetts' },
        { label: 'Technology / Project Type', value: 'Solar' },
        { label: 'Financing', value: '$1,250,000' },
        { label: 'Size', value: '1.5092 MWdc' },
      ],
    });
  });

  it('shows no name, whichever name field is filled', () => {
    const panel = JSON.stringify(
      panelOf({ ...project, title: 'Fort Smith Courthouse' }),
    );
    for (const name of [
      'Newton High School',
      'Newton Public Schools',
      'Fort Smith Courthouse',
    ]) {
      expect(panel).not.toContain(name);
    }
  });

  it('leads with the category when the project has no entity type, and drops the Category line', () => {
    expect(panelOf({ ...project, entity: null })).toMatchObject({
      lead: 'Solar',
      category: 'solar',
      fields: [
        { label: 'Location', value: 'Newton, Massachusetts' },
        { label: 'Technology / Project Type', value: 'Solar' },
        { label: 'Financing', value: '$1,250,000' },
        { label: 'Size', value: '1.5092 MWdc' },
      ],
    });
  });

  it("shows BlueIQ's Other beside the category that Technologies give", () => {
    expect(
      panelOf({
        ...project,
        projectType: ' Other ',
        technologies: ['Solar and EV Chargers'],
      }).fields.slice(0, 3),
    ).toEqual([
      { label: 'Category', value: 'Solar' },
      { label: 'Location', value: 'Newton, Massachusetts' },
      { label: 'Technology / Project Type', value: 'Other' },
    ]);
  });

  it("shows the website's Size ($) as Financing when BlueIQ sends no amount (D-59)", () => {
    for (const financingAmount of [null, undefined]) {
      expect(panelOf({ ...project, financingAmount }).fields).toContainEqual({
        label: 'Financing',
        value: '$1,234,567',
      });
    }
  });

  it('writes large sizes and cents in full', () => {
    const { fields } = panelOf({
      ...project,
      sizeMw: 1234.5678,
      financingAmount: 99.5,
    });
    expect(fields).toContainEqual({ label: 'Size', value: '1,234.5678 MWdc' });
    expect(fields).toContainEqual({ label: 'Financing', value: '$99.50' });
  });

  // A website-only project has none of BlueIQ's fields (G3).
  it('drops blank fields', () => {
    expect(
      panelOf({
        ...project,
        projectType: ' ',
        city: null,
        state: ' ',
        sizeMw: null,
        financingAmount: undefined,
        size: null,
      }).fields,
    ).toEqual([{ label: 'Category', value: 'Solar' }]);
  });

  it('trims the Technology / Project Type', () => {
    expect(
      panelOf({ ...project, projectType: ' Solar  +  Battery ' }).fields,
    ).toContainEqual({
      label: 'Technology / Project Type',
      value: 'Solar + Battery',
    });
  });
});
