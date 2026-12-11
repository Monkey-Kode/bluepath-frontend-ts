/**
 * Whether the projects map lists Upcoming, worked out on the server. The browser loads the state
 * outlines only after the page runs, so the legend would gain Upcoming late. The server pages
 * pass this answer down instead, so Upcoming shows with the other entries (D-61).
 *
 * Only server pages import this module. Turbopack bundles the outlines into the server code as
 * JSON, by a rule in `next.config.ts`, so the answer needs no file read at run time.
 */
import stateOutlines from '@/public/maps/us-states.geojson';
import type { MapProject } from './display';
import type { StateOutlines } from './outlines';
import { hasPurpleState } from './shading';

export const showsUpcoming = (projects: readonly MapProject[]) =>
  hasPurpleState(stateOutlines as StateOutlines, projects);
