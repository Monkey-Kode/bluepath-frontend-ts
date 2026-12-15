import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from 'vitest';
import { CATEGORY_BY_KEY } from '@/lib/categories';
import { MAP_ID } from '@/lib/mapsLoader';
import { contrast, mix } from '@/test/contrast';
import { fakeMaps } from '@/test/fakeMaps';
import { screenPoint } from '@/test/mercator';
import type { Padding } from './camera';
import type { MapProject } from './display';
import { HAWAII_FRAME, insetOutlines, toInset } from './inset';
import {
  createMapLayer,
  type LayerProject,
  STATE_SPAN,
  ZIP_SPAN,
} from './mapLayer';
import type { CountyLines, StateOutlines } from './outlines';
import { idle } from './selection';
import {
  BASE_LAND,
  KEY_STEPS,
  PIPELINE_SHADE,
  SHADES,
  shadeFor,
} from './shading';

const plotted: LayerProject[] = [
  {
    id: 'sun',
    plantName: 'Sun Farm',
    entity: ['School District'],
    projectType: 'Solar',
    location: { lat: 40, lng: -100 },
  },
  {
    id: 'cell',
    plantName: 'Cell Bank',
    entity: ['Hospital'],
    projectType: 'BESS',
    location: { lat: 35, lng: -90 },
  },
  {
    id: 'bulb',
    title: 'Bulb Works',
    entity: ['Courthouse'],
    technologies: ['LED Lighting'],
    location: { lat: 42, lng: -80 },
  },
  {
    id: 'isle',
    projectName: 'Isle Array',
    entity: ['University'],
    projectType: 'Solar',
    location: { lat: 21.3, lng: -157.8 },
  },
];

const notPlotted: LayerProject[] = [
  {
    id: 'hidden',
    plantName: 'Hidden Plant',
    projectType: 'Solar',
    hiddenAt: '2026-11-04T12:00:00Z',
    location: { lat: 40, lng: -100 },
  },
  {
    id: 'inactive',
    plantName: 'Inactive Plant',
    projectType: 'Solar',
    active: false,
    location: { lat: 40, lng: -100 },
  },
  {
    id: 'wind',
    plantName: 'Wind Plant',
    projectType: 'Wind',
    location: { lat: 40, lng: -100 },
  },
  {
    id: 'nowhere',
    plantName: 'Nowhere Plant',
    projectType: 'Solar',
    location: null,
  },
];

const square = (west: number, south: number, east: number, north: number) => [
  [west, south],
  [east, south],
  [east, north],
  [west, north],
  [west, south],
];

const outlines = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Westland' },
      geometry: { type: 'Polygon', coordinates: [square(-105, 35, -95, 45)] },
    },
    {
      type: 'Feature',
      properties: { name: 'Emptyland' },
      geometry: { type: 'Polygon', coordinates: [square(-75, 45, -70, 50)] },
    },
    {
      type: 'Feature',
      properties: { name: 'Hawaii' },
      geometry: {
        type: 'Polygon',
        coordinates: [square(-160.2, 18.9, -154.8, 22.2)],
      },
    },
    {
      type: 'Feature',
      properties: { mask: true },
      geometry: {
        type: 'Polygon',
        coordinates: [square(-180, -85, 180, 85), square(-130, 20, -60, 50)],
      },
    },
  ],
} satisfies StateOutlines;

const countyLines = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { county: true },
      geometry: {
        type: 'MultiLineString',
        coordinates: [
          [
            [-100, 35],
            [-100, 45],
          ],
        ],
      },
    },
  ],
} satisfies CountyLines;

/** Handles bounds that cross the antimeridian, where west is greater than east. */
const holds = (
  bounds: google.maps.LatLngBoundsLiteral,
  { lat, lng }: google.maps.LatLngLiteral,
) =>
  lat >= bounds.south &&
  lat <= bounds.north &&
  (bounds.west <= bounds.east
    ? lng >= bounds.west && lng <= bounds.east
    : lng >= bounds.west || lng <= bounds.east);

const places = {
  maine: { lat: 44.8, lng: -66.95 },
  keyWest: { lat: 24.55, lng: -81.8 },
  seattle: { lat: 47.6, lng: -122.3 },
  sanDiego: { lat: 32.7, lng: -117.2 },
  northDakota: { lat: 49, lng: -100 },
  honolulu: { lat: 21.3, lng: -157.8 },
  hilo: { lat: 19.7, lng: -155.1 },
  anchorage: { lat: 61.2, lng: -149.9 },
  utqiagvik: { lat: 71.3, lng: -156.8 },
  attu: { lat: 52.9, lng: 172.9 },
};

let fake: ReturnType<typeof fakeMaps>;
let element: HTMLElement;
const onPickMarker = vi.fn();
const onClickMap = vi.fn();
let loadCountyLines: Mock<() => Promise<CountyLines>>;

/** The search covers the top, and the key and the legend cover the bottom, with no panel shown. */
const OPEN: Padding = { top: 120, right: 16, bottom: 110, left: 16 };
let padding = OPEN;
let size = { width: 1440, height: 780 };
let reduceMotion = false;
/** Animation frames that the layer asked for and that haven't run yet. */
let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;
/** Reports a new size, as Google's map element does through a ResizeObserver. */
let resize: (() => void) | null = null;

const create = (
  projects: readonly LayerProject[] = [...plotted, ...notPlotted],
  withOutlines: StateOutlines | null = outlines,
  pipeline: readonly MapProject[] = [],
) =>
  createMapLayer(element, fake.libraries, {
    projects,
    pipeline,
    outlines: withOutlines,
    onPickMarker,
    onClickMap,
    padding: () => padding,
    loadCountyLines,
  });

function resizeTo(width: number, height: number) {
  size = { width, height };
  resize?.();
}

/** Runs the waiting frames at each time, in milliseconds. */
function runFrames(...times: number[]) {
  for (const time of times) {
    const waiting = [...frames.values()];
    frames.clear();
    for (const frame of waiting) frame(time);
  }
}

const camera = () => {
  const { center, zoom } = fake.map();
  if (!center || zoom === null) throw new Error('The map has no camera.');
  return { center, zoom };
};

/** True when the point shows inside the part of the map that the UI leaves open. */
const inOpenArea = (point: google.maps.LatLngLiteral) => {
  const { x, y } = screenPoint(point, camera(), size);
  return (
    x >= OPEN.left - 1e-6 &&
    x <= size.width - OPEN.right + 1e-6 &&
    y >= OPEN.top - 1e-6 &&
    y <= size.height - OPEN.bottom + 1e-6
  );
};

/** The degrees of longitude that the open area's typical side spans at the camera's zoom. */
const span = () =>
  (Math.sqrt(
    (size.width - OPEN.left - OPEN.right) *
      (size.height - OPEN.top - OPEN.bottom),
  ) *
    360) /
  (256 * 2 ** camera().zoom);

/** The middle of the open area, where a search pick lands. */
const openMiddle = () => ({
  x: (OPEN.left + size.width - OPEN.right) / 2,
  y: (OPEN.top + size.height - OPEN.bottom) / 2,
});

beforeEach(() => {
  fake = fakeMaps();
  element = document.createElement('div');
  Object.defineProperties(element, {
    clientWidth: { get: () => size.width },
    clientHeight: { get: () => size.height },
  });
  padding = OPEN;
  size = { width: 1440, height: 780 };
  reduceMotion = false;
  frames = new Map();
  nextFrame = 1;
  resize = null;
  onPickMarker.mockReset();
  onClickMap.mockReset();
  loadCountyLines = vi.fn(async () => countyLines);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)' && reduceMotion,
  }));
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    frames.set(nextFrame, frame);
    return nextFrame++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(report: () => void) {
        resize = report;
      }
      observe() {}
      disconnect() {
        resize = null;
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('markers (AC-2.1, AC-2.8)', () => {
  it('plots one marker for each plotted project and none for the rest', () => {
    create();
    expect(fake.markers.map((marker) => marker.title)).toEqual([
      'School District, Solar',
      'Hospital, Battery',
      'Courthouse, Energy Efficiency',
      'University, Solar',
    ]);
    for (const marker of fake.markers) {
      expect(marker.map).toBe(fake.map());
    }
  });

  it("names each marker by its entity type, category, and place, never the project's name (D-56)", () => {
    create([
      {
        id: 'newton',
        plantName: 'Newton High School',
        entity: ['School District'],
        projectType: 'Solar',
        city: 'Newton',
        state: 'MA',
        location: { lat: 42.3, lng: -71.2 },
      },
      {
        id: 'plain',
        plantName: 'Plain Plant',
        projectType: 'Solar',
        state: 'Iowa',
        location: { lat: 42, lng: -93.5 },
      },
    ]);
    expect(fake.markers.map((marker) => marker.title)).toEqual([
      'School District, Solar, Newton, Massachusetts',
      // Without an entity type, the category leads and shows once.
      'Solar, Iowa',
    ]);
  });

  // Hawaii's markers move into its inset, as the inset's tests show (D-55).
  it('places each marker at its project', () => {
    create();
    expect(fake.marker('Hospital').position).toEqual({ lat: 35, lng: -90 });
    expect(fake.marker('Courthouse').position).toEqual({ lat: 42, lng: -80 });
  });

  it('colors each marker from the category definition', () => {
    create();
    expect(fake.marker('School District').dot).toHaveStyle({
      backgroundColor: CATEGORY_BY_KEY.solar.color,
    });
    expect(fake.marker('Hospital').dot).toHaveStyle({
      backgroundColor: CATEGORY_BY_KEY.bess.color,
    });
    expect(fake.marker('Courthouse').dot).toHaveStyle({
      backgroundColor: CATEGORY_BY_KEY.energyEfficiency.color,
    });
  });

  it('makes every marker clickable, so Tab, the arrow keys, Enter, and Space reach it', () => {
    create();
    for (const marker of fake.markers) {
      expect(marker.gmpClickable).toBe(true);
    }
  });

  it('centers each round marker on its position', () => {
    create();
    for (const marker of fake.markers) {
      expect(marker.anchorTop).toBe('-50%');
      expect(marker.dot).toHaveClass('rounded-full');
    }
  });
});

describe('picks and clicks (AC-2.6)', () => {
  it('reports a marker pick with the project and its category', () => {
    create();
    fake.marker('Hospital').pick();
    expect(onPickMarker).toHaveBeenCalledExactlyOnceWith({
      id: 'cell',
      category: 'bess',
    });
    expect(onClickMap).not.toHaveBeenCalled();
  });

  it('reports a click on empty map, but not a marker click that reaches the map', () => {
    create();
    fake.map().trigger('click', { domEvent: { target: element } });
    expect(onClickMap).toHaveBeenCalledTimes(1);

    fake.map().trigger('click', {
      domEvent: { target: fake.marker('School District').dot },
    });
    expect(onClickMap).toHaveBeenCalledTimes(1);
  });
});

describe('marker looks (AC-2.4, AC-2.5, NFR-002)', () => {
  it('raises the picked marker above the rest and dims other categories', () => {
    const layer = create();
    layer.show({ filter: null, project: { id: 'sun', category: 'solar' } });
    const sun = fake.marker('School District');
    expect(sun.look).toBe('selected');
    expect(fake.marker('University').look).toBe('normal');
    expect(fake.marker('Hospital').look).toBe('dimmed');
    expect(fake.marker('Courthouse').look).toBe('dimmed');
    for (const marker of fake.markers) {
      expect(marker.map).toBe(fake.map());
      if (marker !== sun)
        expect(sun.zIndex).toBeGreaterThan(marker.zIndex ?? 0);
    }
  });

  it('takes other categories off the map under a filter, and puts them back after', () => {
    const layer = create();
    layer.show({ filter: 'solar', project: null });
    expect(fake.marker('Hospital').map).toBeNull();
    expect(fake.marker('Courthouse').map).toBeNull();
    expect(fake.marker('School District').map).toBe(fake.map());
    expect(fake.marker('University').look).toBe('normal');

    layer.show(idle);
    for (const marker of fake.markers) {
      expect(marker.map).toBe(fake.map());
      expect(marker.look).toBe('normal');
      expect(marker.zIndex).toBeNull();
    }
  });

  it('animates the scale and fade only when the visitor allows motion', () => {
    create();
    const classes = [...fake.marker('School District').dot.classList];
    expect(classes.some((name) => name.includes('transition'))).toBe(true);
    for (const name of classes.filter((c) => c.includes('transition'))) {
      expect(name).toMatch(/^motion-safe:/);
    }
  });
});

describe('the map (AC-2.9, AC-2.10)', () => {
  it('keeps the Map ID, which holds the base style', () => {
    create();
    expect(fake.map().options.mapId).toBe(MAP_ID);
  });

  it('lets one finger scroll the page', () => {
    create();
    expect(fake.map().options.gestureHandling).toBe('cooperative');
  });

  // Whole zoom levels would leave the lower 48 too small or cut off on most screens.
  it('allows fractional zoom', () => {
    create();
    expect(fake.map().options.isFractionalZoomEnabled).toBe(true);
  });

  it('frames the lower 48 states first, in the part of the map that the UI leaves open', () => {
    create();
    for (const place of [
      places.maine,
      places.keyWest,
      places.seattle,
      places.sanDiego,
      places.northDakota,
    ]) {
      expect(inOpenArea(place)).toBe(true);
    }
    expect(inOpenArea(places.honolulu)).toBe(false);
    expect(inOpenArea(places.anchorage)).toBe(false);
  });

  it('frames the lower 48 again after a resize, until the visitor drags the map', () => {
    create();
    resizeTo(390, 600);
    expect(inOpenArea(places.maine)).toBe(true);
    expect(inOpenArea(places.seattle)).toBe(true);

    fake.map().trigger('dragstart');
    const dragged = camera();
    resizeTo(1440, 780);
    expect(camera()).toEqual(dragged);
  });

  // The zoom buttons, the keyboard, and Ctrl with the wheel move the map without a drag event.
  it('keeps the view after the visitor zooms without a drag', () => {
    create();
    fake.map().setZoom(7);
    const zoomed = camera();
    resizeTo(390, 600);
    expect(camera()).toEqual(zoomed);
  });

  it('keeps the view after the visitor pans without a drag', () => {
    create();
    fake.map().setCenter({ lat: 40, lng: -80 });
    const panned = camera();
    resizeTo(1024, 700);
    expect(camera()).toEqual(panned);
  });

  it('waits until the map has a size', () => {
    size = { width: 0, height: 0 };
    create();
    expect(fake.map().cameraMoves).toBe(0);
    resizeTo(1440, 780);
    expect(inOpenArea(places.keyWest)).toBe(true);
  });

  it('keeps panning and zooming within a region that holds every state', () => {
    create();
    const { restriction } = fake.map().options;
    expect(restriction?.strictBounds).toBe(true);
    const region = restriction?.latLngBounds as google.maps.LatLngBoundsLiteral;
    for (const place of Object.values(places)) {
      expect(holds(region, place)).toBe(true);
    }
    // Beijing stays outside, so the region doesn't wrap the whole world.
    expect(holds(region, { lat: 39.9, lng: 116.4 })).toBe(false);
  });

  it.each([
    { width: 1280, height: 600 },
    // A 1440 px window with the map at its 30rem minimum height.
    { width: 1440, height: 480 },
    { width: 1920, height: 480 },
  ])('leaves the first view room inside the region on a short, wide $width×$height map', (short) => {
    // The search at the top and the resting prompt, key, and legend at the bottom leave a low,
    // wide open area. A region that is too narrow makes Google clamp the first view, and the UI
    // covers part of the lower 48.
    size = short;
    padding = { top: 102, right: 16, bottom: 156, left: 16 };
    create();
    const region = fake.map().options.restriction
      ?.latLngBounds as google.maps.LatLngBoundsLiteral;
    const { lat } = camera().center;
    // The region's edges lie at or past the screen's sides. It crosses the antimeridian, so its
    // west edge counts from 360 degrees back.
    const west = screenPoint({ lat, lng: region.west - 360 }, camera(), size);
    const east = screenPoint({ lat, lng: region.east }, camera(), size);
    expect(west.x).toBeLessThanOrEqual(0);
    expect(east.x).toBeGreaterThanOrEqual(size.width);
  });
});

describe('outlines and mask (AC-2.1, AC-2.2)', () => {
  it('draws the outlines file in the data layer, with Hawaii in its inset', () => {
    create();
    expect(fake.map().data.added).toEqual([insetOutlines(outlines)]);
  });

  it('masks land outside the US in solid white', () => {
    create();
    expect(fake.map().data.styleOf({ mask: true })).toMatchObject({
      fillColor: '#ffffff',
      fillOpacity: 1,
      strokeWeight: 0,
    });
  });

  it('shades a state by the plotted projects inside it', () => {
    create();
    // The school district is the one plotted project in Westland. The hidden, inactive, and
    // uncategorized projects there don't count.
    expect(fake.map().data.styleOf({ name: 'Westland' })).toMatchObject({
      fillColor: shadeFor(1, 1),
      fillOpacity: 1,
    });
  });

  it('scales the shades to the busiest state (D-57)', () => {
    const { location } = plotted[0];
    create([
      ...plotted,
      { id: 'sun-2', entity: ['City'], projectType: 'Solar', location },
      { id: 'sun-3', entity: ['City'], projectType: 'Solar', location },
    ]);
    const { data } = fake.map();
    // Westland's 3 projects make it the busiest state, so Hawaii's 1 takes the lightest shade.
    expect(data.styleOf({ name: 'Westland' }).fillColor).toBe(SHADES[5]);
    expect(data.styleOf({ name: 'Hawaii', inset: true }).fillColor).toBe(
      SHADES[0],
    );
  });

  it('leaves a state with no projects unfilled, so the base land shows', () => {
    create();
    expect(fake.map().data.styleOf({ name: 'Emptyland' })).toMatchObject({
      fillOpacity: 0,
    });
  });

  it('fills a state with pipeline projects and nothing built in purple, with no marker (D-61)', () => {
    create(plotted, outlines, [
      { projectType: 'Upcoming', location: { lat: 47, lng: -72 } },
      { projectStatus: 'Under Construction', state: 'HI', location: null },
    ]);
    const { data } = fake.map();
    expect(data.styleOf({ name: 'Emptyland' })).toMatchObject({
      fillColor: PIPELINE_SHADE,
      fillOpacity: 1,
    });
    expect(fake.markers).toHaveLength(plotted.length);
  });

  it('keeps the blue shade in a state that also has built projects (D-61)', () => {
    create(plotted, outlines, [
      { projectType: 'Upcoming', location: { lat: 40, lng: -100 } },
    ]);
    expect(fake.map().data.styleOf({ name: 'Westland' }).fillColor).toBe(
      shadeFor(1, 1),
    );
  });

  it('fills the Hawaii inset in purple when Hawaii has only pipeline projects (D-61)', () => {
    create(plotted.slice(0, 3), outlines, [
      { projectStatus: 'Under Construction', location: places.honolulu },
    ]);
    expect(
      fake.map().data.styleOf({ name: 'Hawaii', inset: true }),
    ).toMatchObject({ fillColor: PIPELINE_SHADE, fillOpacity: 1 });
  });

  it('lets clicks on states, the mask, and the inset reach the map', () => {
    create();
    for (const properties of [
      { mask: true },
      { name: 'Westland' },
      { name: 'Emptyland' },
      { name: 'Hawaii', inset: true },
      { frame: true },
    ]) {
      expect(fake.map().data.styleOf(properties).clickable).toBe(false);
    }
  });

  it('still plots markers when the outlines failed to load', () => {
    create(plotted, null);
    expect(fake.map().data.added).toEqual([]);
    expect(fake.markers).toHaveLength(plotted.length);
  });
});

describe('the Hawaii inset (AC-2.10, D-55)', () => {
  const inFrame = ({ lat, lng }: google.maps.LatLngLiteral) =>
    lat >= HAWAII_FRAME.south &&
    lat <= HAWAII_FRAME.north &&
    lng >= HAWAII_FRAME.west &&
    lng <= HAWAII_FRAME.east;

  it("draws Hawaii's markers in the inset, inside the first view", () => {
    create();
    const isle = fake.marker('University').position;
    expect(isle).toEqual(toInset(places.honolulu));
    expect(inFrame(isle)).toBe(true);
    expect(inOpenArea(isle)).toBe(true);
    // A marker outside Hawaii stays at its pin.
    expect(fake.marker('School District').position).toEqual({
      lat: 40,
      lng: -100,
    });
  });

  it("shades the inset by Hawaii's real pins", () => {
    create();
    expect(
      fake.map().data.styleOf({ name: 'Hawaii', inset: true }),
    ).toMatchObject({ fillColor: shadeFor(1, 1), fillOpacity: 1 });
  });

  // The inset sits over the white mask, so a clear fill would hide it.
  it('fills an inset without projects with the base land', () => {
    create(plotted.filter(({ id }) => id !== 'isle'));
    expect(
      fake.map().data.styleOf({ name: 'Hawaii', inset: true }),
    ).toMatchObject({ fillColor: BASE_LAND, fillOpacity: 1 });
  });

  it('draws the inset above the mask, and the frame as a thin line above both', () => {
    create();
    const { data } = fake.map();
    const mask = data.styleOf({ mask: true }).zIndex ?? 0;
    const inset = data.styleOf({ name: 'Hawaii', inset: true }).zIndex ?? 0;
    const frame = data.styleOf({ frame: true });
    expect(inset).toBeGreaterThan(mask);
    expect(frame.zIndex ?? 0).toBeGreaterThan(inset);
    expect(frame).toMatchObject({ fillOpacity: 0, strokeWeight: 1 });
  });

  it('flies to the inset for a Hawaii state pick', () => {
    reduceMotion = true;
    const layer = create();
    layer.focus({ kind: 'state', name: 'Hawaii' });
    expect(inFrame(camera().center)).toBe(true);
    expect(inOpenArea(toInset(places.hilo))).toBe(true);
  });

  it("leaves Hawaii's markers at their pins when the map draws no inset", () => {
    const noHawaii = {
      ...outlines,
      features: outlines.features.filter(
        ({ properties }) =>
          !('name' in properties && properties.name === 'Hawaii'),
      ),
    };
    for (const withOutlines of [null, noHawaii]) {
      fake = fakeMaps();
      create(plotted, withOutlines);
      expect(fake.marker('University').position).toEqual(places.honolulu);
    }
  });

  it('centers a Hawaii ZIP at its real spot when the map draws no inset', () => {
    reduceMotion = true;
    const layer = create(plotted, null);
    layer.focus({ kind: 'point', point: places.honolulu });
    const landed = screenPoint(places.honolulu, camera(), size);
    expect(landed.x).toBeCloseTo(openMiddle().x, 6);
    expect(landed.y).toBeCloseTo(openMiddle().y, 6);
  });

  it('centers a Hawaii ZIP in the inset', () => {
    reduceMotion = true;
    const layer = create();
    layer.focus({ kind: 'point', point: places.honolulu });
    const landed = screenPoint(toInset(places.honolulu), camera(), size);
    expect(landed.x).toBeCloseTo(openMiddle().x, 6);
    expect(landed.y).toBeCloseTo(openMiddle().y, 6);
    // The real spot, which the mask hides, sits far off screen.
    expect(inOpenArea(places.honolulu)).toBe(false);
  });
});

describe('county lines (AC-2.15, NFR-008, D-58)', () => {
  const zoomIn = (levels: number) => {
    const first = camera().zoom;
    fake.map().setZoom(first + levels);
    return first;
  };
  const countyStyle = () => fake.map().data.styleOf({ county: true });

  it('loads no county lines at the first view, even as it follows a resize', () => {
    create();
    resizeTo(1280, 720);
    expect(loadCountyLines).not.toHaveBeenCalled();
    expect(fake.map().data.added).toEqual([insetOutlines(outlines)]);
  });

  it("loads and shows the lines from twice the first view's scale", async () => {
    create();
    const first = zoomIn(0.9);
    expect(loadCountyLines).not.toHaveBeenCalled();
    fake.map().setZoom(first + 1);
    expect(loadCountyLines).toHaveBeenCalledOnce();
    await vi.waitFor(() =>
      expect(fake.map().data.added).toContainEqual(countyLines),
    );
    expect(countyStyle().visible).toBe(true);
  });

  it('shows the lines after a state pick', async () => {
    reduceMotion = true;
    const layer = create();
    layer.focus({ kind: 'state', name: 'Westland' });
    await vi.waitFor(() => expect(countyStyle().visible).toBe(true));
  });

  it('hides the lines when the map zooms back out, and shows them again without a reload', async () => {
    create();
    const first = zoomIn(2);
    await vi.waitFor(() => expect(countyStyle().visible).toBe(true));
    fake.map().setZoom(first);
    expect(countyStyle().visible).toBe(false);
    fake.map().setZoom(first + 2);
    expect(countyStyle().visible).toBe(true);
    expect(loadCountyLines).toHaveBeenCalledOnce();
  });

  it('keeps the map working when the lines fail to load, and tries again at the next zoom once the map settles', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    loadCountyLines.mockRejectedValueOnce(new Error('missing'));
    create();
    const first = zoomIn(2);
    await vi.waitFor(() => expect(error).toHaveBeenCalledOnce());
    expect(fake.map().data.added).toEqual([insetOutlines(outlines)]);
    expect(countyStyle().visible).toBe(false);
    fake.map().trigger('idle');
    fake.map().setZoom(first + 3);
    expect(loadCountyLines).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(countyStyle().visible).toBe(true));
    error.mockRestore();
  });

  /** Runs a whole flight, one frame at a time, and lets any load settle after each frame. */
  const flyFrame = async (time: number) => {
    runFrames(time);
    await new Promise((settled) => setTimeout(settled, 0));
  };
  const FLIGHT = [1000, 1100, 1200, 1300, 1400, 1500, 1600, 1800, 2500];

  it('tries a failed load once in a flight, not at every frame', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    loadCountyLines.mockRejectedValue(new Error('offline'));
    const layer = create();
    layer.focus({ kind: 'state', name: 'Westland' });
    for (const time of FLIGHT) await flyFrame(time);
    expect(loadCountyLines).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it('starts one load while the zoom keeps changing during it', async () => {
    loadCountyLines.mockReturnValueOnce(new Promise(() => {}));
    const layer = create();
    layer.focus({ kind: 'state', name: 'Westland' });
    for (const time of FLIGHT) await flyFrame(time);
    expect(loadCountyLines).toHaveBeenCalledOnce();
  });

  it('draws the lines thinner and fainter than the state borders, over the shading, and never takes a click', () => {
    create();
    const { data } = fake.map();
    const state = data.styleOf({ name: 'Westland' });
    const county = countyStyle();
    const frame = data.styleOf({ frame: true });
    expect(county.strokeWeight ?? 0).toBeLessThan(state.strokeWeight ?? 0);
    expect(county.strokeOpacity ?? 0).toBeLessThan(state.strokeOpacity ?? 0);
    expect(county.zIndex ?? 0).toBeGreaterThan(state.zIndex ?? 0);
    expect(county.zIndex ?? 0).toBeLessThan(frame.zIndex ?? 0);
    expect(county.clickable).toBe(false);
  });

  it('keeps the county lines visible on every shade, the base land, and the pipeline purple', () => {
    create();
    const { strokeColor = '', strokeOpacity = 1 } = countyStyle();
    // A line drawn at an opacity shows as its color mixed with the fill under it.
    for (const fill of [...KEY_STEPS, PIPELINE_SHADE]) {
      const line = mix(strokeColor, fill, strokeOpacity);
      expect(contrast(line, fill)).toBeGreaterThanOrEqual(1.4);
    }
  });

  it('loads no lines when the state outlines failed to load', () => {
    create(plotted, null);
    zoomIn(2);
    expect(loadCountyLines).not.toHaveBeenCalled();
  });

  it('draws no lines that arrive after destroy', async () => {
    let arrive: (lines: CountyLines) => void = () => {};
    loadCountyLines.mockReturnValueOnce(
      new Promise((resolve) => {
        arrive = resolve;
      }),
    );
    const layer = create();
    zoomIn(2);
    layer.destroy();
    arrive(countyLines);
    await Promise.resolve();
    expect(fake.map().data.added).toEqual([insetOutlines(outlines)]);
  });
});

describe('destroy', () => {
  it('stops a flight and stops framing on resize', () => {
    const layer = create();
    layer.focus({ kind: 'project', id: 'cell' });
    layer.destroy();
    expect(frames.size).toBe(0);
    expect(resize).toBeNull();
  });

  it('takes the markers off the map and stops reporting clicks', () => {
    const layer = create();
    layer.destroy();
    for (const marker of fake.markers) {
      expect(marker.map).toBeNull();
    }
    fake.map().trigger('click', { domEvent: { target: element } });
    expect(onClickMap).not.toHaveBeenCalled();
  });
});

describe('the camera for a search pick (AC-9.3 to AC-9.5, NFR-002)', () => {
  const cellBank = { lat: 35, lng: -90 };

  it("flies to a project's marker at state level, so nearby markers show", () => {
    const layer = create();
    const before = fake.map().cameraMoves;
    layer.focus({ kind: 'project', id: 'cell' });
    runFrames(1000, 1300, 1600, 2500);

    expect(fake.map().cameraMoves - before).toBeGreaterThan(2);
    expect(span()).toBeCloseTo(STATE_SPAN, 6);
    const landed = screenPoint(cellBank, camera(), size);
    expect(landed.x).toBeCloseTo(openMiddle().x, 6);
    expect(landed.y).toBeCloseTo(openMiddle().y, 6);
  });

  it('jumps in one move when the visitor prefers reduced motion', () => {
    reduceMotion = true;
    const layer = create();
    const before = fake.map().cameraMoves;
    layer.focus({ kind: 'project', id: 'cell' });

    expect(fake.map().cameraMoves - before).toBe(1);
    expect(frames.size).toBe(0);
    expect(span()).toBeCloseTo(STATE_SPAN, 6);
  });

  it('stops a flight in progress for a new pick', () => {
    const layer = create();
    layer.focus({ kind: 'project', id: 'cell' });
    runFrames(1000, 1200);
    layer.focus({ kind: 'project', id: 'sun' });
    // Only the new flight waits for a frame.
    expect(frames.size).toBe(1);
    runFrames(2000, 2200, 4000);

    const landed = screenPoint({ lat: 40, lng: -100 }, camera(), size);
    expect(landed.x).toBeCloseTo(openMiddle().x, 6);
    expect(landed.y).toBeCloseTo(openMiddle().y, 6);
  });

  it('stops a flight when the visitor drags the map', () => {
    const layer = create();
    layer.focus({ kind: 'project', id: 'cell' });
    runFrames(1000, 1200);
    fake.map().trigger('dragstart');
    expect(frames.size).toBe(0);
    const dragged = camera();
    runFrames(1400, 2500);
    expect(camera()).toEqual(dragged);
  });

  it('leaves the camera alone for a project without a marker', () => {
    const layer = create();
    const before = camera();
    layer.focus({ kind: 'project', id: 'hidden' });
    runFrames(1000, 3000);
    expect(camera()).toEqual(before);
  });

  it("fits a state's outline in the open area", () => {
    reduceMotion = true;
    const layer = create();
    layer.focus({ kind: 'state', name: 'Westland' });
    for (const corner of [
      { lat: 45, lng: -105 },
      { lat: 35, lng: -95 },
    ]) {
      expect(inOpenArea(corner)).toBe(true);
    }
    expect(camera().zoom).toBeGreaterThan(4);
  });

  it('leaves the camera alone for a state when the outlines failed to load', () => {
    const layer = create(undefined, null);
    const before = camera();
    layer.focus({ kind: 'state', name: 'Westland' });
    runFrames(1000, 3000);
    expect(camera()).toEqual(before);
  });

  it('centers on a ZIP with its nearby towns in view', () => {
    reduceMotion = true;
    const layer = create();
    const phoenix = { lat: 33.45, lng: -112.07 };
    layer.focus({ kind: 'point', point: phoenix });
    expect(span()).toBeCloseTo(ZIP_SPAN, 6);
    const landed = screenPoint(phoenix, camera(), size);
    expect(landed.x).toBeCloseTo(openMiddle().x, 6);
    expect(landed.y).toBeCloseTo(openMiddle().y, 6);
  });

  it('stops framing the lower 48 on resize once a search moves the map', () => {
    reduceMotion = true;
    const layer = create();
    layer.focus({ kind: 'project', id: 'cell' });
    const picked = camera();
    resizeTo(1024, 700);
    expect(camera()).toEqual(picked);
  });

  it('flies back to the lower 48 for a cleared search, and frames them on resize again', () => {
    const layer = create();
    layer.focus({ kind: 'state', name: 'Westland' });
    runFrames(1000, 3000);
    expect(inOpenArea(places.maine)).toBe(false);

    layer.focus({ kind: 'home' });
    expect(frames.size).toBe(1);
    runFrames(4000, 4600, 6000);
    for (const place of [
      places.maine,
      places.keyWest,
      places.seattle,
      places.sanDiego,
      places.northDakota,
    ]) {
      expect(inOpenArea(place)).toBe(true);
    }

    resizeTo(390, 600);
    expect(inOpenArea(places.maine)).toBe(true);
    expect(inOpenArea(places.seattle)).toBe(true);
  });

  it('jumps back to the lower 48 with reduced motion, and frames them on resize again', () => {
    reduceMotion = true;
    const layer = create();
    layer.focus({ kind: 'state', name: 'Westland' });
    layer.focus({ kind: 'home' });
    expect(frames.size).toBe(0);
    expect(inOpenArea(places.maine)).toBe(true);

    resizeTo(390, 600);
    expect(inOpenArea(places.maine)).toBe(true);
    expect(inOpenArea(places.seattle)).toBe(true);
  });

  it('keeps the view when the visitor drags during the flight back', () => {
    const layer = create();
    layer.focus({ kind: 'state', name: 'Westland' });
    runFrames(1000, 3000);
    layer.focus({ kind: 'home' });
    runFrames(4000, 4300);
    fake.map().trigger('dragstart');
    const dragged = camera();
    runFrames(6000);
    resizeTo(390, 600);
    expect(camera()).toEqual(dragged);
  });

  it('moves the camera without touching the selection', () => {
    const layer = create();
    layer.focus({ kind: 'project', id: 'sun' });
    layer.focus({ kind: 'point', point: { lat: 40, lng: -100 } });
    runFrames(1000, 3000);
    expect(onPickMarker).not.toHaveBeenCalled();
    expect(onClickMap).not.toHaveBeenCalled();
  });
});
