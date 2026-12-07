/**
 * State shading for the projects map (FR-003, AC-2.2). The map's states and the "Projects per
 * state" key both read `SHADES`, so they always agree. The shades scale to the busiest state (D-57).
 */
import { isPlotted, type MapProject } from './display';
import { type StateOutlines, stateAt } from './outlines';

/**
 * The six shades, darkest first. The colors are sampled from the design's key in
 * `.agents/specs/assets/bluepath-map.jpg`.
 */
export const SHADES = [
  '#6788B1',
  '#7899C2',
  '#8DABD1',
  '#A1BEDC',
  '#B2CEE6',
  '#C8DEF3',
] as const;

/** Keeps a count at an exact power of the top count from rounding down a step. */
const ROUNDING = 1e-9;

/**
 * The shade for a state's count, against the busiest state's count (D-57). The steps split the
 * range on a log scale, because most states have few projects. Only the busiest state reaches
 * the lightest shade. No projects gives null, so the state keeps the base fill.
 */
export function shadeFor(count: number, most: number): string | null {
  if (count < 1) return null;
  const top = SHADES.length - 1;
  if (count >= most) return SHADES[top];
  const step = Math.floor((top * Math.log(count)) / Math.log(most) + ROUNDING);
  return SHADES[step];
}

/**
 * Counts plotted projects per state by their coordinates, not their State field. It takes no
 * legend filter, so the shading stays fixed while a filter is on.
 */
export function countByState(
  outlines: StateOutlines,
  projects: readonly MapProject[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const project of projects) {
    if (!isPlotted(project)) continue;
    const state = stateAt(outlines, project.location);
    if (state) counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  return counts;
}
