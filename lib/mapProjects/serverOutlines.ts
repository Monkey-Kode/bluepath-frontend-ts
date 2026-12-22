/**
 * The state outlines for server code (D-61, D-62). Turbopack bundles each file as JSON, by a rule
 * in `next.config.ts`, so server pages read no file at run time. The `server-only` import fails
 * the build if client code imports this module, so the browser never downloads the outlines with
 * the page's code.
 */
import 'server-only';
import stateOutlines from '@/public/maps/us-states.geojson';
import type { StateOutlines } from './outlines';
import detailedStates from './us-states-detailed.geojson';

/** The projects map's outlines, simplified for a whole-country view. */
export const serverOutlines = stateOutlines as StateOutlines;

/**
 * Finer outlines for a case study's state map, which draws one state large (D-62).
 * `scripts/build-detailed-state-outlines.md` records how the file is built.
 */
export const detailedOutlines = detailedStates as StateOutlines;
