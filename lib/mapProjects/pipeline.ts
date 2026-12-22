/**
 * Pipeline projects: those that BluePath hasn't built yet. The client wants only their states
 * shaded, with no project details, so they show no marker, panel, search row, or ticker entry,
 * and they don't count toward the density shading (D-61).
 */
import { isShown, type MapProject, normalized } from './display';

/**
 * BlueIQ's new Technology / Project Type for projects not built yet. William proposed it, and
 * BlueIQ hasn't named it yet, so "Upcoming" follows his example (D-61).
 */
export const isUpcoming = (projectType: string | null | undefined) =>
  normalized(projectType) === 'upcoming';

/** The old BlueIQ file's Project Status for plants not built yet (D-61). */
export const isUnderConstruction = (status: string | null | undefined) =>
  normalized(status) === 'under construction';

/**
 * Splits the projects into built ones and shown pipeline ones, each in their first order. A
 * project is pipeline when its Technology / Project Type is Upcoming. Until any shown project
 * uses Upcoming, the old file's Project Status decides instead. BlueIQ's daily file has no status,
 * so once it sends Upcoming, an old status can't keep a finished plant off the map (D-61).
 */
export function splitPipeline<T extends MapProject>(projects: readonly T[]) {
  const shown = projects.filter(isShown);
  const byType = shown.some((project) => isUpcoming(project.projectType));
  const isPipeline = (project: T) =>
    byType
      ? isUpcoming(project.projectType)
      : isUnderConstruction(project.projectStatus);
  const built: T[] = [];
  const pipeline: T[] = [];
  for (const project of projects) {
    (isShown(project) && isPipeline(project) ? pipeline : built).push(project);
  }
  return { built, pipeline };
}
