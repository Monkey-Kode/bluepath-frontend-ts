/**
 * The state outlines and the mask outside the US (FR-003, D-2), and the county lines (AC-2.15,
 * D-58). The map loads them from `STATE_OUTLINES_URL` and `COUNTY_LINES_URL`.
 * `scripts/build-state-outlines.md` and `scripts/build-county-lines.md` record how the files are
 * built.
 */
import { STATE_ABBREVIATIONS } from '@/utils/extractState';

/** A GeoJSON position, as [longitude, latitude]. */
type Position = readonly number[];
export type Ring = readonly Position[];

export type OutlineGeometry =
  | { readonly type: 'Polygon'; readonly coordinates: readonly Ring[] }
  | {
      readonly type: 'MultiPolygon';
      readonly coordinates: readonly (readonly Ring[])[];
    };

export interface OutlineFeature {
  readonly type: 'Feature';
  /**
   * A state carries its full name. The file's one mask feature carries `mask: true`. The map
   * layer's drawn copy adds `inset` to Hawaii, a second mask, and a `frame` (D-55).
   */
  readonly properties: {
    readonly name?: string;
    readonly mask?: boolean;
    readonly inset?: boolean;
    readonly frame?: boolean;
  };
  readonly geometry: OutlineGeometry;
}

export interface StateOutlines {
  readonly type: 'FeatureCollection';
  readonly features: readonly OutlineFeature[];
}

export const STATE_OUTLINES_URL = '/maps/us-states.geojson';

/** The borders between counties in the same state, as one feature that carries `county: true`. */
export interface CountyLines {
  readonly type: 'FeatureCollection';
  readonly features: readonly {
    readonly type: 'Feature';
    readonly properties: { readonly county: true };
    readonly geometry: {
      readonly type: 'MultiLineString';
      readonly coordinates: readonly Ring[];
    };
  }[];
}

export const COUNTY_LINES_URL = '/maps/us-county-lines.geojson';

/**
 * The states on the map, by two-letter code: the 50 states and DC, less Alaska. The client left
 * Alaska off on Nov 19, because BluePath has no work there yet (D-54). The outlines file leaves it
 * out too, so the mask covers it.
 */
export const MAP_STATES = Object.entries(STATE_ABBREVIATIONS).filter(
  ([code]) => code !== 'AK',
);

/** Casts a ray east from the point and counts the edges it crosses. */
function crossesOddly(ring: Ring, { lat, lng }: google.maps.LatLngLiteral) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
    )
      inside = !inside;
  }
  return inside;
}

/** A polygon holds a point inside its outer ring and outside its holes. */
function polygonContains(
  rings: readonly Ring[],
  point: google.maps.LatLngLiteral,
) {
  return rings.filter((ring) => crossesOddly(ring, point)).length % 2 === 1;
}

export function contains(
  geometry: OutlineGeometry,
  point: google.maps.LatLngLiteral,
) {
  return geometry.type === 'Polygon'
    ? polygonContains(geometry.coordinates, point)
    : geometry.coordinates.some((rings) => polygonContains(rings, point));
}

/** The full name of the state that holds the point, or null outside every state. */
export function stateAt(
  outlines: StateOutlines,
  point: google.maps.LatLngLiteral,
): string | null {
  const feature = outlines.features.find(
    (f) => f.properties.name && contains(f.geometry, point),
  );
  return feature?.properties.name ?? null;
}

/**
 * The box around a state's outline, for State search (AC-9.4). A state can pass the 180th
 * meridian, as Alaska's Aleutians do, so an east longitude counts as its west equivalent. The box
 * then has west greater than east, which Google reads as crossing the meridian. Alaska is off the
 * map for now (D-54).
 */
export function boundsOf(
  outlines: StateOutlines,
  name: string,
): google.maps.LatLngBoundsLiteral | null {
  const feature = outlines.features.find((f) => f.properties.name === name);
  if (!feature) return null;
  const polygons =
    feature.geometry.type === 'Polygon'
      ? [feature.geometry.coordinates]
      : feature.geometry.coordinates;
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const [x, y] of polygons.flat(2)) {
    const lng = x > 0 ? x - 360 : x;
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, y);
    north = Math.max(north, y);
  }
  return { west: west < -180 ? west + 360 : west, south, east, north };
}

/** Fetches a map file. It throws when the file is missing or unreadable. */
async function loadMapFile<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`${url} answered with status ${response.status}.`);
  return (await response.json()) as T;
}

export const loadStateOutlines = () =>
  loadMapFile<StateOutlines>(STATE_OUTLINES_URL);

/** The map loads the county lines only once it zooms in far enough to show them (NFR-008). */
export const loadCountyLines = () => loadMapFile<CountyLines>(COUNTY_LINES_URL);
