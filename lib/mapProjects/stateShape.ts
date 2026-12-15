/**
 * A state's outline as an SVG path, with a pin at the project, for the case study's state map
 * (AC-5.3, D-62). The server draws it from the outlines file, so the browser loads no map data.
 */
import { STATE_ABBREVIATIONS, stateName } from '@/utils/extractState';
import { clean, hasCoordinates, type MapProject } from './display';
import { boundsOf, type Ring, type StateOutlines, stateAt } from './outlines';

export interface StateShape {
  /** The state's full name. */
  readonly name: string;
  /** The outline in the view box `0 0 width height`. */
  readonly path: string;
  readonly width: number;
  readonly height: number;
  /** The project's spot in the view box, or null when its coordinates miss the state. */
  readonly pin: { readonly x: number; readonly y: number } | null;
  /** The city and the state's code, such as "Brockton, MA", or the state's name alone. */
  readonly place: string;
}

/** The view box's longer side. */
const SIZE = 200;

const CODES = new Map(
  Object.entries(STATE_ABBREVIATIONS).map(([code, name]) => [name, code]),
);

const round = (value: number) => Math.round(value * 10) / 10;

/** The state that the project's coordinates fall in, else its State field, as search does. */
function stateOf(
  outlines: StateOutlines,
  project: Pick<MapProject, 'location' | 'state'>,
) {
  const byPin = hasCoordinates(project)
    ? stateAt(outlines, project.location)
    : null;
  return { name: byPin ?? stateName(project.state), pinned: byPin !== null };
}

export function stateShape(
  outlines: StateOutlines,
  project: Pick<MapProject, 'location' | 'state' | 'city'>,
): StateShape | null {
  const { name, pinned } = stateOf(outlines, project);
  const feature =
    name &&
    outlines.features.find(({ properties }) => properties.name === name);
  const box = name && boundsOf(outlines, name);
  if (!feature || !box) return null;

  const { geometry } = feature;
  const rings: readonly Ring[] =
    geometry.type === 'Polygon'
      ? geometry.coordinates
      : geometry.coordinates.flat();
  const { west, east, north, south } = box;
  // A degree of longitude shrinks toward the poles. The state's middle latitude sets the squeeze.
  const squeeze = Math.cos((((north + south) / 2) * Math.PI) / 180);
  const spanX = (east - west) * squeeze;
  const spanY = north - south;
  const scale = SIZE / Math.max(spanX, spanY);
  const at = (lng: number, lat: number) => ({
    x: round((lng - west) * squeeze * scale),
    y: round((north - lat) * scale),
  });

  const path = rings
    .map((ring) => {
      // GeoJSON repeats the first point at the end. `Z` closes the ring instead.
      const open = ring.slice(0, -1);
      return `${open
        .map(([lng = 0, lat = 0], index) => {
          const { x, y } = at(lng, lat);
          return `${index === 0 ? 'M' : 'L'}${x},${y}`;
        })
        .join('')}Z`;
    })
    .join('');

  const city = clean(project.city);
  const code = CODES.get(name);
  return {
    name,
    path,
    width: round(spanX * scale),
    height: round(spanY * scale),
    pin:
      pinned && hasCoordinates(project)
        ? at(project.location.lng, project.location.lat)
        : null,
    place: city && code ? `${city}, ${code}` : name,
  };
}
