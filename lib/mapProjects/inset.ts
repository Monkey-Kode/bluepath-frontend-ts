/**
 * The Hawaii inset (AC-2.10, D-55). The map layer draws Hawaii southwest of California, inside the
 * first view, so it shows without zooming out. Only the drawing moves. Shading and State search
 * still place each project by its real pin, against the real outlines.
 */
import type {
  OutlineFeature,
  OutlineGeometry,
  Ring,
  StateOutlines,
} from './outlines';

type Point = google.maps.LatLngLiteral;
type Bounds = google.maps.LatLngBoundsLiteral;

/** Hawaii's main islands, with a margin. The outlines file holds no other Hawaiian islands. */
const HAWAII: Bounds = {
  south: 18.6,
  west: -160.55,
  north: 22.55,
  east: -154.5,
};

/** The inset's middle, off Baja California. Mexico is masked white there (D-2). */
const TARGET: Point = { lat: 26.9, lng: -119.6 };

/** How much larger Hawaii draws than at its real spot. */
const SCALE = 1.2;

const MIDDLE: Point = {
  lat: (HAWAII.south + HAWAII.north) / 2,
  lng: (HAWAII.west + HAWAII.east) / 2,
};

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * Google's map stretches north-south distances more the farther a place sits from the equator.
 * The inset sits farther north than Hawaii, so latitudes shrink to keep the islands' shape.
 */
const LAT_SCALE =
  (SCALE * Math.cos(radians(TARGET.lat))) / Math.cos(radians(MIDDLE.lat));

const move = ({ lat, lng }: Point): Point => ({
  lat: TARGET.lat + (lat - MIDDLE.lat) * LAT_SCALE,
  lng: TARGET.lng + (lng - MIDDLE.lng) * SCALE,
});

const holds = (bounds: Bounds, { lat, lng }: Point) =>
  lat >= bounds.south &&
  lat <= bounds.north &&
  lng >= bounds.west &&
  lng <= bounds.east;

/** Moves a point in Hawaii into the inset. Every other point stays where it is. */
export function toInset(point: Point): Point {
  return holds(HAWAII, point) ? move(point) : point;
}

const southwest = move({ lat: HAWAII.south, lng: HAWAII.west });
const northeast = move({ lat: HAWAII.north, lng: HAWAII.east });

/** The box around the inset. It sits inside the lower 48's first view and touches no state. */
export const HAWAII_FRAME: Bounds = {
  south: southwest.lat,
  west: southwest.lng,
  north: northeast.lat,
  east: northeast.lng,
};

const box = ({ south, west, north, east }: Bounds): OutlineGeometry => ({
  type: 'Polygon',
  coordinates: [
    [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
      [west, south],
    ],
  ],
});

const moveRing = (ring: Ring) =>
  ring.map(([lng, lat]) => {
    const moved = move({ lat, lng });
    return [moved.lng, moved.lat];
  });

const moveGeometry = (geometry: OutlineGeometry): OutlineGeometry =>
  geometry.type === 'Polygon'
    ? { type: 'Polygon', coordinates: geometry.coordinates.map(moveRing) }
    : {
        type: 'MultiPolygon',
        coordinates: geometry.coordinates.map((rings) => rings.map(moveRing)),
      };

/**
 * The outlines as the map draws them. Hawaii moves into the inset and keeps its name, so its
 * shade still follows its count. The mask has holes at Hawaii's real spot, so a white box covers
 * them. A frame marks the inset. Outlines without Hawaii come back as they are.
 */
export function insetOutlines(outlines: StateOutlines): StateOutlines {
  const hawaii = outlines.features.find((f) => f.properties.name === 'Hawaii');
  if (!hawaii) return outlines;
  const moved: OutlineFeature = {
    ...hawaii,
    properties: { ...hawaii.properties, inset: true },
    geometry: moveGeometry(hawaii.geometry),
  };
  return {
    ...outlines,
    features: [
      ...outlines.features.map((feature) =>
        feature === hawaii ? moved : feature,
      ),
      { type: 'Feature', properties: { mask: true }, geometry: box(HAWAII) },
      {
        type: 'Feature',
        properties: { frame: true },
        geometry: box(HAWAII_FRAME),
      },
    ],
  };
}
