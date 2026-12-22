/** How a case study shows its project. The archive card and the detail page share these rules. */
import { categoryLabel } from '@/lib/categories';
import {
  clean,
  displayName,
  filledFields,
  financingOf,
  locationOf,
  type MapProject,
  type PanelField,
  sizeOf,
} from '@/lib/mapProjects/display';

type CaseStudyProject = Pick<
  MapProject,
  | 'plantName'
  | 'projectName'
  | 'title'
  | 'projectType'
  | 'technologies'
  | 'city'
  | 'state'
>;

/** The project's category and place, such as "Solar · Lincoln, Nebraska". Either part may be missing. */
export function caseStudyLabel(
  project: CaseStudyProject | null | undefined,
): string | null {
  if (!project) return null;
  return (
    [categoryLabel(project), locationOf(project)].filter(Boolean).join(' · ') ||
    null
  );
}

/** The case study's own title. A blank one uses the project's name. */
export function caseStudyTitle(caseStudy: {
  title?: string | null;
  project?: CaseStudyProject | null;
}): string {
  return (
    caseStudy.title?.trim() ||
    (caseStudy.project && displayName(caseStudy.project)) ||
    'Untitled case study'
  );
}

/** A stat in the strip, a label over its value. It has the map panel's field shape. */
export type CaseStudyStat = PanelField;

type StatsProject = Pick<
  MapProject,
  'projectType' | 'technologies' | 'sizeMw' | 'financingAmount' | 'size'
>;

/**
 * The stats strip under the case study's header (AC-5.3, D-62). The editor's stats win. Without
 * them, the strip shows the project's category, size, and financing, worded as the map panel
 * words them.
 */
export function caseStudyStats({
  stats,
  project,
}: {
  stats?: readonly { label?: string | null; value?: string | null }[] | null;
  project?: StatsProject | null;
}): CaseStudyStat[] {
  const typed = (stats ?? []).flatMap(({ label, value }) => {
    const pair = { label: clean(label), value: clean(value) };
    return pair.label && pair.value ? [pair] : [];
  });
  if (typed.length > 0 || !project) return typed;
  return filledFields([
    ['Category', categoryLabel(project)],
    ['Size', sizeOf(project)],
    ['Financing', financingOf(project)],
  ]);
}
