import { describe, expect, it } from 'vitest';
import { caseStudyStats } from './caseStudies';

const project = {
  projectType: 'Solar + BESS',
  technologies: null,
  sizeMw: 1.86,
  financingAmount: 2400000,
  size: null,
};

describe('caseStudyStats (AC-5.3, D-62)', () => {
  it("shows the editor's stats, in order, when there are any", () => {
    expect(
      caseStudyStats({
        stats: [
          { label: 'PV', value: '1.86 MW' },
          { label: ' BESS ', value: '1 MW / 4 MWh' },
          // A half-filled stat can't publish, but a draft preview may still have one.
          { label: 'PPA', value: ' ' },
        ],
        project,
      }),
    ).toEqual([
      { label: 'PV', value: '1.86 MW' },
      { label: 'BESS', value: '1 MW / 4 MWh' },
    ]);
  });

  it("defaults to the project's category, size, and financing, as the map panel words them", () => {
    expect(caseStudyStats({ stats: null, project })).toEqual([
      { label: 'Category', value: 'Solar + Battery' },
      { label: 'Size', value: '1.86 MWdc' },
      { label: 'Financing', value: '$2,400,000' },
    ]);
    expect(caseStudyStats({ stats: [], project })).toHaveLength(3);
  });

  it('leaves out what the project lacks', () => {
    expect(
      caseStudyStats({
        stats: null,
        project: { ...project, projectType: 'Wind', financingAmount: null },
      }),
    ).toEqual([{ label: 'Size', value: '1.86 MWdc' }]);
    expect(caseStudyStats({ stats: null, project: null })).toEqual([]);
  });
});
