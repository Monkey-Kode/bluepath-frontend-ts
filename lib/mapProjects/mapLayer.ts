/**
 * The Google map behind the projects map (FR-002, FR-003, AC-2.10). It draws the markers, the
 * state outlines, and the mask. `components/Projects.tsx` owns the selection and calls `show`
 * after each change. Tests pass the fake classes from `test/fakeMaps.ts`.
 *
 * The base look, blue land and white water with no labels, comes from the Map ID's cloud style
 * in Google Cloud, not from this code.
 */
import { CATEGORY_BY_KEY, categoryOf } from '@/lib/categories';
import { MAP_ID, type MapsLibraries } from '@/lib/mapsLoader';
import { prefersReducedMotion } from '@/lib/reducedMotion';
import {
  type Camera,
  cameraAlong,
  cameraForBounds,
  centerFor,
  type Padding,
  zoomForSpan,
} from './camera';
import { isPlotted, labelOf, type MapProject } from './display';
import { insetOutlines, toInset } from './inset';
import { boundsOf, type CountyLines, type StateOutlines } from './outlines';
import { type Look, markerLook, type PickedProject } from './selection';
import {
  BASE_LAND,
  countByState,
  PIPELINE_SHADE,
  purpleStates,
  shadeFor,
} from './shading';

export interface LayerProject extends MapProject {
  id: string;
}

export interface MapLayerOptions {
  /** Every project but the pipeline. The layer plots only those that `isPlotted` accepts. */
  projects: readonly LayerProject[];
  /** Projects not built yet. They only fill their state, where nothing is built (D-61). */
  pipeline: readonly MapProject[];
  /** Null when the outlines failed to load. The map then shows no shading and no mask. */
  outlines: StateOutlines | null;
  onPickMarker: (project: PickedProject) => void;
  /** A click on the map that hits no marker. */
  onClickMap: () => void;
  /** How far the search, panel, key, and legend reach over each edge of the map, in pixels. */
  padding: () => Padding;
  /** Called the first time the map zooms in far enough to show the county lines (NFR-008). */
  loadCountyLines: () => Promise<CountyLines>;
}

/**
 * Where a search moves the map (AC-9.3 to AC-9.5). `home` is the first view, for a cleared search
 * (AC-9.10).
 */
export type FocusTarget =
  | { readonly kind: 'project'; readonly id: string }
  | { readonly kind: 'state'; readonly name: string }
  | { readonly kind: 'point'; readonly point: google.maps.LatLngLiteral }
  | { readonly kind: 'home' };

export interface MapLayer {
  /** Upcoming hides every marker, since upcoming projects have none (D-61). */
  show(look: Look): void;
  /** Flies to the target. Under reduced motion, it jumps (NFR-002). */
  focus(target: FocusTarget): void;
  destroy(): void;
}

/**
 * About one large state's width in degrees of longitude, across the open area's typical side. A
 * picked project then shows with the markers around it on any screen (D-43).
 */
export const STATE_SPAN = 12;

/** A searched ZIP with the towns around it (AC-9.5). */
export const ZIP_SPAN = 5;

/** A small state, such as Rhode Island, stops at this zoom. */
const STATE_MAX_ZOOM = 9;

/** How long a search pick's flight takes. */
const FLIGHT_MS = 1200;

/**
 * County lines show from this many zoom levels past the first view, about twice its scale, where a
 * picked state lands (D-58).
 */
const COUNTY_ZOOM = 1;

/** The first view (AC-2.10). The Hawaii inset sits inside it (D-55). */
export const LOWER_48: google.maps.LatLngBoundsLiteral = {
  south: 24.4,
  west: -124.8,
  north: 49.4,
  east: -66.9,
};

/**
 * Panning and zooming stay inside this region (AC-2.10). It crosses the antimeridian, so west is
 * greater than east. The mask reaches past every edge, so the white
 * surround never ends. The south edge leaves room to center the lower 48 above a phone's legend,
 * where the map's middle sits far south of the lower 48. The east and west edges sit about 140
 * degrees either side of the lower 48's middle. That leaves room for a wide, short open area,
 * such as a 1920 px window with the map at its minimum height. A narrower region makes Google
 * clamp the first view, and the UI covers part of the lower 48.
 */
const US_REGION: google.maps.LatLngBoundsLiteral = {
  south: -35,
  west: 124,
  north: 80,
  east: 44,
};

const SURROUND = '#ffffff';

/**
 * County lines draw in faint white, so they show on the base land and on the darkest shade. They
 * are thinner and fainter than the state borders, so the two kinds of line never look alike
 * (D-58, D-60).
 */
const COUNTY_COLOR = '#FFFFFF';

/** The inset's frame takes the base land's blue, as a thin line on the white surround. */
const FRAME_COLOR = BASE_LAND;

/** Whether two cameras match, give or take rounding in Google's own copy. */
const sameCamera = (a: Camera, b: Camera | null) =>
  b !== null &&
  Math.abs(a.zoom - b.zoom) < 1e-6 &&
  Math.abs(a.center.lat - b.center.lat) < 1e-6 &&
  Math.abs(a.center.lng - b.center.lng) < 1e-6;

/** A selected marker draws above every other marker. */
const SELECTED_Z = 1000;

/**
 * `data-look` holds the look from `markerLook`. A dot grows a little under the pointer or with
 * keyboard focus on its marker, and a selected dot grows more. Reduced motion skips the
 * transitions, so the size and the fade change at once (NFR-002). The client asked on Dec 15 for
 * plain dots like the legend's, without the light ring, and 9 px, about 10% under the old 10 px
 * (D-64).
 */
const DOT_CLASSES =
  'block size-2.25 rounded-full motion-safe:transition hover:scale-130 in-focus-visible:scale-130 data-[look=dimmed]:opacity-30 data-[look=selected]:scale-160';

export function createMapLayer(
  element: HTMLElement,
  { Map, AdvancedMarkerElement }: MapsLibraries,
  {
    projects,
    pipeline,
    outlines,
    onPickMarker,
    onClickMap,
    padding,
    loadCountyLines,
  }: MapLayerOptions,
): MapLayer {
  const map = new Map(element, {
    mapId: MAP_ID,
    // One finger scrolls the page. Two fingers, or Ctrl with the wheel, move the map (AC-2.9).
    gestureHandling: 'cooperative',
    clickableIcons: false,
    // The design shows no map controls. The zoom buttons stay for pointer users.
    disableDefaultUI: true,
    zoomControl: true,
    restriction: { latLngBounds: US_REGION, strictBounds: true },
    // The lower 48 fill the open area exactly, and a flight moves smoothly.
    isFractionalZoomEnabled: true,
  });
  const sizeOf = () => ({
    width: element.clientWidth,
    height: element.clientHeight,
  });

  const cameraNow = (): Camera | null => {
    const center = map.getCenter()?.toJSON();
    const zoom = map.getZoom();
    return center && zoom !== undefined ? { center, zoom } : null;
  };

  let flight: number | null = null;
  const stopFlight = () => {
    if (flight !== null) cancelAnimationFrame(flight);
    flight = null;
  };

  // The first view follows the map's size until the visitor or a search moves the map. Only a drag
  // fires an event. The zoom buttons, the keyboard, and Ctrl with the wheel show up as a camera
  // that differs from the last refit's.
  let moved = false;
  let framed: Camera | null = null;
  const firstView = () => cameraForBounds(LOWER_48, sizeOf(), padding());
  const frame = () => {
    const size = sizeOf();
    if (moved || size.width === 0 || size.height === 0) return;
    if (framed && !sameCamera(framed, cameraNow())) {
      moved = true;
      return;
    }
    map.moveCamera(firstView());
    framed = cameraNow();
  };
  /** Back at the first view, the map follows its size again. */
  const backHome = () => {
    moved = false;
    framed = cameraNow();
  };
  frame();
  const resizes =
    typeof ResizeObserver === 'function' ? new ResizeObserver(frame) : null;
  resizes?.observe(element);
  const drags = map.addListener('dragstart', () => {
    moved = true;
    stopFlight();
  });
  /** `landed` runs once the camera reaches `to`. A drag that stops the flight skips it. */
  const fly = (to: Camera, landed?: () => void) => {
    moved = true;
    stopFlight();
    const from = cameraNow();
    if (prefersReducedMotion() || !from) {
      map.moveCamera(to);
      landed?.();
      return;
    }
    let start: number | null = null;
    const step = (time: number) => {
      start ??= time;
      const t = Math.min(1, (time - start) / FLIGHT_MS);
      map.moveCamera(t < 1 ? cameraAlong(from, to, t, sizeOf()) : to);
      flight = t < 1 ? requestAnimationFrame(step) : null;
      if (t === 1) landed?.();
    };
    flight = requestAnimationFrame(step);
  };

  // The map draws Hawaii in its inset. Counts and search still use the real outlines (D-55).
  const drawn = outlines && insetOutlines(outlines);
  const shading =
    outlines && drawn
      ? drawOutlines(
          map,
          drawn,
          countByState(outlines, projects),
          purpleStates(outlines, projects, pipeline),
        )
      : null;
  // Hawaii's pins move only into an inset that the map drew. Without one, they stay at home.
  const drawnAt =
    drawn && drawn !== outlines
      ? toInset
      : (point: google.maps.LatLngLiteral) => point;

  // The county lines load the first time they show. A failed load waits until the camera stops,
  // then tries again at the next zoom. So a flight or a pinch tries at most once, not every frame.
  let counties: 'waiting' | 'loading' | 'failed' | 'drawn' = 'waiting';
  let destroyed = false;
  const showCounties = () => {
    const zoom = map.getZoom();
    if (!shading || zoom === undefined) return;
    const shown = zoom >= firstView().zoom + COUNTY_ZOOM;
    if (counties === 'drawn') shading.showCounties(shown);
    if (!shown || counties !== 'waiting') return;
    counties = 'loading';
    loadCountyLines().then(
      (lines) => {
        if (destroyed) return;
        map.data.addGeoJson(lines);
        counties = 'drawn';
        showCounties();
      },
      (error: unknown) => {
        console.error('The county lines failed to load:', error);
        counties = 'failed';
      },
    );
  };
  const zooms = map.addListener('zoom_changed', showCounties);
  const settles = map.addListener('idle', () => {
    if (counties === 'failed') counties = 'waiting';
  });

  const markers = projects.filter(isPlotted).flatMap((project) => {
    const category = categoryOf(project);
    if (!category) return [];
    const { color } = CATEGORY_BY_KEY[category];
    const { lead, category: named, place } = labelOf(project);
    // Google gets plain coordinates, without Sanity's `_type` on a geopoint. A pin in Hawaii
    // moves into the inset (D-55).
    const position = drawnAt({
      lat: project.location.lat,
      lng: project.location.lng,
    });
    const dot = document.createElement('span');
    dot.className = DOT_CLASSES;
    dot.style.backgroundColor = color;
    const marker = new AdvancedMarkerElement({
      map,
      position,
      // The hover text and accessible name give no project name (D-56).
      title: [lead, named, place].filter(Boolean).join(', '),
      content: dot,
      // A clickable marker takes Tab, the arrow keys, Enter, and Space (AC-2.8).
      gmpClickable: true,
      // Centers the dot on its position. Google's default anchor is the bottom center.
      anchorTop: '-50%',
    });
    const picked = { id: project.id, category };
    marker.addEventListener('gmp-click', () => onPickMarker(picked));
    return [{ marker, dot, picked, position }];
  });

  const clicks = map.addListener(
    'click',
    (event: google.maps.MapMouseEvent) => {
      // Google may pass a marker click on to the map. Only a click on empty map clears.
      const target = event.domEvent?.target;
      if (
        target instanceof Node &&
        markers.some(({ marker }) => marker.contains(target))
      )
        return;
      onClickMap();
    },
  );

  return {
    show(shown) {
      for (const { marker, dot, picked } of markers) {
        const look = markerLook(shown, picked);
        dot.dataset.look = look;
        marker.zIndex = look === 'selected' ? SELECTED_Z : null;
        const shownOn = look === 'hidden' ? null : map;
        if (marker.map !== shownOn) marker.map = shownOn;
      }
    },
    focus(target) {
      if (target.kind === 'home') {
        fly(firstView(), backHome);
        return;
      }
      if (target.kind === 'state') {
        const bounds = drawn && boundsOf(drawn, target.name);
        if (bounds)
          fly(cameraForBounds(bounds, sizeOf(), padding(), STATE_MAX_ZOOM));
        return;
      }
      const point =
        target.kind === 'point'
          ? drawnAt(target.point)
          : markers.find(({ picked }) => picked.id === target.id)?.position;
      if (!point) return;
      const zoom = zoomForSpan(
        target.kind === 'point' ? ZIP_SPAN : STATE_SPAN,
        sizeOf(),
        padding(),
      );
      // Each move sets the center and the zoom together, so the map's bounds never clamp the
      // center at the old zoom first.
      fly({ center: centerFor(point, zoom, padding()), zoom });
    },
    destroy() {
      destroyed = true;
      stopFlight();
      resizes?.disconnect();
      drags.remove();
      clicks.remove();
      zooms.remove();
      settles.remove();
      for (const { marker } of markers) marker.map = null;
    },
  };
}

/**
 * The mask draws lowest. The states and Hawaii's inset draw over it, the county lines over the
 * states, and the inset's frame over everything.
 */
const Z = { mask: 0, state: 1, county: 2, frame: 3 } as const;

/**
 * `counts` come from the real outlines and never see a legend filter, so the shading stays fixed
 * (AC-2.2). The busiest state sets the scale (D-57). `showCounties` shows or hides the county
 * lines once they are in the data layer.
 */
function drawOutlines(
  map: google.maps.Map,
  drawn: StateOutlines,
  counts: ReadonlyMap<string, number>,
  purple: ReadonlySet<string>,
) {
  map.data.addGeoJson(drawn);
  const most = Math.max(0, ...counts.values());
  let countiesShown = false;
  // `clickable: false` lets a click on a state or the mask reach the map and clear the selection.
  const style = (
    feature: google.maps.Data.Feature,
  ): google.maps.Data.StyleOptions => {
    if (feature.getProperty('county') === true)
      return {
        visible: countiesShown,
        strokeColor: COUNTY_COLOR,
        strokeOpacity: 0.35,
        strokeWeight: 0.5,
        clickable: false,
        zIndex: Z.county,
      };
    if (feature.getProperty('mask') === true)
      return {
        fillColor: SURROUND,
        fillOpacity: 1,
        strokeWeight: 0,
        clickable: false,
        zIndex: Z.mask,
      };
    if (feature.getProperty('frame') === true)
      return {
        fillOpacity: 0,
        strokeColor: FRAME_COLOR,
        strokeOpacity: 0.6,
        strokeWeight: 1,
        clickable: false,
        zIndex: Z.frame,
      };
    const name = feature.getProperty('name');
    const state = typeof name === 'string' ? name : '';
    // A state with only pipeline projects turns purple (D-61). A state with no projects at all
    // shows the Map ID's base land. The inset has none under it.
    const fill =
      shadeFor(counts.get(state) ?? 0, most) ??
      (purple.has(state) ? PIPELINE_SHADE : null) ??
      (feature.getProperty('inset') === true ? BASE_LAND : null);
    return {
      fillColor: fill ?? SURROUND,
      fillOpacity: fill ? 1 : 0,
      strokeColor: SURROUND,
      strokeOpacity: 0.6,
      strokeWeight: 1,
      clickable: false,
      zIndex: Z.state,
    };
  };
  map.data.setStyle(style);
  return {
    showCounties(shown: boolean) {
      if (shown === countiesShown) return;
      countiesShown = shown;
      // A new function makes Google style every feature again.
      map.data.setStyle((feature) => style(feature));
    },
  };
}
