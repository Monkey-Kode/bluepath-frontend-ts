import { evaluate, parse } from 'groq-js';
import { describe, expect, it } from 'vitest';
import type {
  AllCaseStudiesQueryResult,
  CaseStudy,
  CaseStudyBySlugQueryResult,
  Casestudies,
} from '@/sanity.types';
import { allCaseStudiesQuery, caseStudyBySlugQuery } from './queries';

const system = {
  _createdAt: '2026-01-01T00:00:00Z',
  _updatedAt: '2026-01-01T00:00:00Z',
  _rev: 'rev-1',
};

// Another project sits first, so a query that reads any project instead of the referenced one fails.
const otherProject: Casestudies = {
  _id: 'project-other',
  _type: 'casestudies',
  ...system,
  plantName: 'Fresno Retrofit',
  projectType: 'Energy Efficiency',
  technologies: ['LED lighting'],
  city: 'Fresno',
  state: 'California',
};

const project: Casestudies = {
  _id: 'project-lincoln',
  _type: 'casestudies',
  ...system,
  plantName: 'Lincoln Solar',
  projectType: 'Solar',
  technologies: ['Solar PV'],
  city: 'Lincoln',
  state: 'Nebraska',
  location: { _type: 'geopoint', lat: 40.81, lng: -96.68 },
  sizeMw: 1.5,
  financingAmount: 1250000,
};

const caseStudy: CaseStudy = {
  _id: 'case-study-lincoln',
  _type: 'caseStudy',
  ...system,
  project: { _type: 'reference', _ref: project._id },
  title: 'Lincoln goes solar',
  slug: { _type: 'slug', current: 'lincoln-solar' },
  publishedAt: '2026-10-01T00:00:00Z',
};

async function run<Result>(
  query: string,
  dataset: unknown[],
  params: Record<string, unknown> = {},
): Promise<Result> {
  const value = await evaluate(parse(query, { params }), { dataset, params });
  return (await value.get()) as Result;
}

/** The project fields that the archive card and the case study page show. */
async function projectsShown(projectNow: Casestudies) {
  const dataset = [otherProject, projectNow, caseStudy];
  const archive = await run<AllCaseStudiesQueryResult>(
    allCaseStudiesQuery,
    dataset,
  );
  const page = await run<CaseStudyBySlugQueryResult>(
    caseStudyBySlugQuery,
    dataset,
    { slug: 'lincoln-solar' },
  );
  return { card: archive[0]?.project, page: page?.project };
}

describe('case study queries (AC-6.4)', () => {
  it("show the project's current name, category, and location", async () => {
    expect(await projectsShown(project)).toEqual({
      card: {
        plantName: 'Lincoln Solar',
        projectName: null,
        title: null,
        projectType: 'Solar',
        technologies: ['Solar PV'],
        city: 'Lincoln',
        state: 'Nebraska',
      },
      // The page also draws the state map and the default stats (D-62).
      page: {
        plantName: 'Lincoln Solar',
        projectName: null,
        title: null,
        projectType: 'Solar',
        technologies: ['Solar PV'],
        city: 'Lincoln',
        state: 'Nebraska',
        location: { _type: 'geopoint', lat: 40.81, lng: -96.68 },
        sizeMw: 1.5,
        financingAmount: 1250000,
        size: null,
      },
    });
  });

  it('follow a change to the project with no edit to the case study', async () => {
    const changed: Casestudies = {
      ...project,
      plantName: 'Lincoln Solar Farm',
      projectName: 'Lincoln Community Energy',
      projectType: 'Solar + BESS',
      technologies: ['Solar PV', 'Battery storage'],
      city: 'Council Bluffs',
      state: 'Iowa',
      location: { _type: 'geopoint', lat: 41.26, lng: -95.86 },
      sizeMw: 2.4,
    };
    const expected = {
      plantName: 'Lincoln Solar Farm',
      projectName: 'Lincoln Community Energy',
      title: null,
      projectType: 'Solar + BESS',
      technologies: ['Solar PV', 'Battery storage'],
      city: 'Council Bluffs',
      state: 'Iowa',
    };
    expect(await projectsShown(changed)).toEqual({
      card: expected,
      page: {
        ...expected,
        location: { _type: 'geopoint', lat: 41.26, lng: -95.86 },
        sizeMw: 2.4,
        financingAmount: 1250000,
        size: null,
      },
    });
  });
});

describe('case study map image (D-62)', () => {
  it("gives the map image the editor's text alternative, not the asset's", async () => {
    const asset = {
      _id: 'image-map-1',
      _type: 'sanity.imageAsset',
      ...system,
      altText: 'Massachusetts map export',
      originalFilename: 'ma-map.png',
      url: 'https://cdn.example/ma-map.png',
    };
    const withMap: CaseStudy = {
      ...caseStudy,
      mapImage: {
        _type: 'image',
        asset: { _type: 'reference', _ref: asset._id },
        alt: 'Brockton, Massachusetts',
      },
    };
    const page = await run<CaseStudyBySlugQueryResult>(
      caseStudyBySlugQuery,
      [project, withMap, asset],
      { slug: 'lincoln-solar' },
    );
    expect(page?.mapImage).toMatchObject({
      alt: 'Brockton, Massachusetts',
      asset: { _id: 'image-map-1' },
    });
  });
});
