/**
 * Whether the projects map lists Upcoming, worked out on the server. The browser loads the state
 * outlines only after the page runs, so the legend would gain Upcoming late. The server pages
 * pass this answer down instead, so Upcoming shows with the other entries (D-61).
 */
import type { MapProject } from './display';
import { serverOutlines } from './serverOutlines';
import { hasPurpleState } from './shading';

export const showsUpcoming = (projects: readonly MapProject[]) =>
  hasPurpleState(serverOutlines, projects);
