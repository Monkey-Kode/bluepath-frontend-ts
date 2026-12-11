/**
 * State shading for the projects map (FR-003, AC-2.2). The map's states and the "Project density"
 * key both read these colors, so they always agree. The shades scale to the busiest state (D-57),
 * and darker means more projects (D-60).
 */
import { isPlotted, type MapProject } from './display';
import { type StateOutlines, stateAt } from './outlines';

/**
 * The Map ID's land, sampled from a state with no projects. It is the light end of the key. The
 * Hawaii inset sits over the mask, so it paints this itself when Hawaii has no projects (D-55).
 */
export const BASE_LAND = '#6884A7';

/**
 * The six shades, for the fewest projects first. Each step is darker than the last, from just
 * darker than the base land to a navy near the brand blue. The steps run evenly in OKLCH
 * lightness, from 0.535 to 0.265 at hue 255.5 (D-60).
 */
export const SHADES = [
  '#526F96',
  '#3E5E87',
  '#2B4D78',
  '#1A3D6A',
  '#0A305C',
  '#00244F',
] as const;

/** The key's steps, lightest first: the base land for no projects, then each shade. */
export const KEY_STEPS = [BASE_LAND, ...SHADES] as const;

/** Keeps a count at an exact power of the top count from rounding down a step. */
const ROUNDING = 1e-9;

/**
 * The shade for a state's count, against the busiest state's count (D-57). The steps split the
 * range on a log scale, because most states have few projects. Only the busiest state reaches
 * the darkest shade. No projects gives null, so the state keeps the base fill.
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
