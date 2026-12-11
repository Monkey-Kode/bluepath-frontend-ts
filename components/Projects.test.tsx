import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { flushSync } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COUNTY_LINES_URL,
  type StateOutlines,
  STATE_OUTLINES_URL,
} from '@/lib/mapProjects/outlines';
import { PIPELINE_SHADE } from '@/lib/mapProjects/shading';
import { loadMaps, type MapsLibraries } from '@/lib/mapsLoader';
import type {
  CasestudiesQueryResult,
  ProjectMapQueryResult,
} from '@/sanity.types';
import {
  destroyIntersectionMocking,
  mockAllIsIntersecting,
  setupIntersectionMocking,
} from 'react-intersection-observer/test-utils';
import { fakeMaps } from '@/test/fakeMaps';
import {
  PREVIEW_LOOPS,
  PREVIEW_STEP_MS,
} from './projectMap/useCategoryPreview';
import Projects from './Projects';

vi.mock('@/lib/mapsLoader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mapsLoader')>()),
  loadMaps: vi.fn(),
}));

type CaseStudy = CasestudiesQueryResult[number];

const blank: CaseStudy = {
  _id: '',
  id: '',
  title: null,
  plantId: null,
  plantName: null,
  projectName: null,
  projectId: null,
  projectType: null,
  projectStatus: null,
  active: true,
  hiddenAt: null,
  entity: null,
  financing: null,
  size: null,
  technologies: null,
  sizeMw: null,
  financingAmount: null,
  content: null,
  address: null,
  city: null,
  state: null,
  location: null,
  image: null,
};

const at = (lat: number, lng: number) => ({
  _type: 'geopoint' as const,
  lat,
  lng,
});

const casestudies: CaseStudy[] = [
  {
    ...blank,
    _id: 'sun',
    id: 'sun',
    plantName: 'Sun Farm',
    entity: ['School District'],
    projectType: 'Solar',
    location: at(40, -100),
  },
  {
    ...blank,
    _id: 'cell',
    id: 'cell',
    plantName: 'Cell Bank',
    entity: ['Hospital'],
    projectType: 'BESS',
    location: at(35, -90),
  },
  {
    ...blank,
    _id: 'isle',
    id: 'isle',
    plantName: 'Isle Array',
    entity: ['University'],
    projectType: 'Solar',
    location: at(21.3, -157.8),
  },
];

const copy = {
  restingPrompt: 'Pick a marker or a category to learn more.',
  categoryDescriptions: {
    energyEfficiency: null,
    solar: null,
    solarBess: null,
    bess: 'Batteries store power for later.',
  },
} satisfies ProjectMapQueryResult;

const outlines = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Westland' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-105, 35],
            [-95, 35],
            [-95, 45],
            [-105, 45],
            [-105, 35],
          ],
        ],
      },
    },
  ],
} satisfies StateOutlines;

const loadMapsMock = vi.mocked(loadMaps);
let fake: ReturnType<typeof fakeMaps>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fake = fakeMaps();
  loadMapsMock.mockReset();
  loadMapsMock.mockResolvedValue(fake.libraries);
  fetchMock = vi.fn(async () => Response.json(outlines));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The panel's one live region. */
const panel = () => {
  const region = document.querySelector<HTMLElement>('[aria-live]');
  if (!region) throw new Error('The panel is missing.');
  return region;
};

const legendEntry = (name: string) => screen.getByRole('button', { name });

const legendList = () =>
  screen.getByRole('list', { name: 'Filter the map by category' });

/** The legend's Upcoming entry, which ends the list, or null without one (D-61). */
const upcomingEntry = () => {
  const last = within(legendList()).getAllByRole('listitem').at(-1);
  const entry = last?.firstElementChild ?? null;
  return entry?.textContent?.startsWith('Upcoming') ? entry : null;
};

const searchBox = () =>
  screen.getByRole('combobox', { name: 'Search by name, state, or ZIP code' });

/** A state east of Westland. Only an upcoming project sits in it, so it turns purple. */
const eastland = {
  type: 'Feature',
  properties: { name: 'Eastland' },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-90, 36],
        [-80, 36],
        [-80, 45],
        [-90, 45],
        [-90, 36],
      ],
    ],
  },
} satisfies StateOutlines['features'][number];

/** Under Construction counts as upcoming while no project is Upcoming (D-61). */
const upcomingSite: CaseStudy = {
  ...blank,
  _id: 'site',
  id: 'site',
  plantName: 'Site Plant',
  entity: ['Fire Station'],
  projectType: 'Solar',
  projectStatus: 'Under Construction',
  location: at(40, -85),
};

/** Renders the map with Eastland purple and waits for the markers. */
const showWithPurple = async () => {
  fetchMock.mockImplementation(async () =>
    Response.json({ ...outlines, features: [...outlines.features, eastland] }),
  );
  const view = render(
    <Projects
      page={{ id: 'projects' }}
      casestudies={[...casestudies, upcomingSite]}
      projectMap={copy}
      upcoming
    />,
  );
  await waitFor(() => expect(fake.markers).toHaveLength(3));
  return view;
};

/** Renders the map and waits until the layer shows the first selection. */
const show = async () => {
  const view = render(
    <Projects
      page={{ id: 'projects' }}
      casestudies={casestudies}
      projectMap={copy}
    />,
  );
  await waitFor(() => {
    expect(fake.markers).toHaveLength(3);
    for (const marker of fake.markers) expect(marker.look).toBe('normal');
  });
  return view;
};

describe('Projects map selection (AC-2.4 to AC-2.7)', () => {
  it('shows the picked project in the panel and marks its marker and category', async () => {
    await show();
    act(() => fake.marker('Hospital').pick());

    expect(within(panel()).getByText('Hospital')).toBeVisible();
    // The entity type stands in for the plant's name (D-56).
    expect(panel()).not.toHaveTextContent('Cell Bank');
    expect(fake.marker('Hospital').look).toBe('selected');
    expect(fake.marker('School District').look).toBe('dimmed');
    expect(legendEntry('Battery')).toHaveAttribute('data-look', 'match');
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'faded');
  });

  it('shows a picked project in the panel, never in a Google popup (AC-0.2)', async () => {
    const InfoWindow = vi.fn();
    vi.stubGlobal('google', { maps: { InfoWindow } });
    await show();
    act(() => fake.marker('School District').pick());

    expect(within(panel()).getByText('School District')).toBeVisible();
    expect(InfoWindow).not.toHaveBeenCalled();
  });

  it('puts the panel right after the legend, so Tab goes from a legend entry to the picked project (AC-2.8)', async () => {
    const user = userEvent.setup();
    await show();
    act(() => fake.marker('Hospital').pick());
    // Energy Efficiency is the legend's last entry.
    act(() => legendEntry('Energy Efficiency').focus());
    await user.tab();

    expect(panel()).toHaveFocus();
  });

  it('filters by a legend category and shows its description (AC-2.5)', async () => {
    const user = userEvent.setup();
    await show();
    await user.click(legendEntry('Battery'));

    expect(legendEntry('Battery')).toHaveAttribute('aria-pressed', 'true');
    expect(fake.marker('Hospital').map).toBe(fake.map());
    expect(fake.marker('School District').map).toBeNull();
    expect(fake.marker('University').map).toBeNull();
    expect(panel()).toHaveAttribute('data-view', 'category');
    expect(
      within(panel()).getByText('Batteries store power for later.'),
    ).toBeVisible();
  });

  it('filters by a legend category without a description and keeps the panel at rest (AC-2.5)', async () => {
    const user = userEvent.setup();
    await show();
    await user.click(legendEntry('Solar'));

    expect(legendEntry('Solar')).toHaveAttribute('aria-pressed', 'true');
    expect(fake.marker('School District').map).toBe(fake.map());
    expect(fake.marker('Hospital').map).toBeNull();
    expect(panel()).toHaveAttribute('data-view', 'resting');
    expect(panel()).not.toHaveTextContent('Solar');
    expect(panel()).toHaveTextContent(copy.restingPrompt);
  });

  it('puts the panel right after the legend, so Tab goes from a legend entry to its description (AC-2.8)', async () => {
    const user = userEvent.setup();
    await show();
    await user.click(legendEntry('Battery'));
    // Energy Efficiency is the legend's last entry.
    act(() => legendEntry('Energy Efficiency').focus());
    await user.tab();

    expect(panel()).toHaveFocus();
  });

  it('shows a hovered legend category on its own, as the preview does, until the pointer leaves the legend (AC-2.14)', async () => {
    const user = userEvent.setup();
    await show();
    await user.hover(legendEntry('Battery'));

    expect(fake.marker('Hospital').map).toBe(fake.map());
    expect(fake.marker('School District').map).toBeNull();
    expect(fake.marker('University').map).toBeNull();
    expect(legendEntry('Battery')).toHaveAttribute('data-look', 'filter');
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'faded');
    // Hover is a look. No entry is pressed, and the panel stays at rest.
    expect(legendEntry('Battery')).toHaveAttribute('aria-pressed', 'false');
    expect(panel()).toHaveAttribute('data-view', 'resting');

    // A gap between entries keeps the category, so the map doesn't flash between them. A browser
    // names the element that the pointer moved to. User-event leaves it out, which React reads as
    // leaving the page, so this move names it by hand.
    act(() => {
      fireEvent.pointerOut(legendEntry('Battery'), {
        relatedTarget: legendList(),
      });
      fireEvent.pointerOver(legendList(), {
        relatedTarget: legendEntry('Battery'),
      });
    });
    expect(fake.marker('School District').map).toBeNull();

    await user.unhover(legendList());
    for (const marker of fake.markers) {
      expect(marker.map).toBe(fake.map());
      expect(marker.look).toBe('normal');
    }
    expect(legendEntry('Battery')).toHaveAttribute('data-look', 'normal');
  });

  it('keeps the picked project on the map and in the panel while a legend entry is hovered', async () => {
    const user = userEvent.setup();
    await show();
    act(() => fake.marker('Hospital').pick());
    await user.hover(legendEntry('Solar'));

    expect(fake.marker('School District').map).toBe(fake.map());
    expect(fake.marker('Hospital').look).toBe('selected');
    expect(within(panel()).getByText('Hospital')).toBeVisible();
  });

  it("shows a legend click's result at once, while the pointer stays on the entry", async () => {
    const user = userEvent.setup();
    await show();
    await user.hover(legendEntry('Battery'));
    await user.click(legendEntry('Battery'));
    expect(legendEntry('Battery')).toHaveAttribute('aria-pressed', 'true');

    // The second click turns the filter off, and the full map returns under the pointer.
    await user.click(legendEntry('Battery'));
    expect(legendEntry('Battery')).toHaveAttribute('aria-pressed', 'false');
    for (const marker of fake.markers) expect(marker.map).toBe(fake.map());
  });

  it('returns to the resting prompt after a click on empty map', async () => {
    await show();
    act(() => fake.marker('Hospital').pick());
    act(() =>
      fake.map().trigger('click', { domEvent: { target: fake.map().element } }),
    );

    expect(panel()).toHaveTextContent(copy.restingPrompt);
    for (const marker of fake.markers) expect(marker.look).toBe('normal');
  });

  // The legend has no "all" entry, so a click anywhere else turns a filter off.
  it('returns to the resting prompt after a click outside the map and its UI', async () => {
    const user = userEvent.setup();
    await show();
    await user.click(legendEntry('Battery'));
    await user.click(document.querySelector('[data-map-key]') as Element);

    expect(panel()).toHaveTextContent(copy.restingPrompt);
    expect(legendEntry('Battery')).toHaveAttribute('aria-pressed', 'false');

    act(() => fake.marker('Hospital').pick());
    await user.click(document.body);
    expect(panel()).toHaveTextContent(copy.restingPrompt);
  });

  it('keeps the selection on a click in the panel, the legend, or the search', async () => {
    const user = userEvent.setup();
    await show();
    act(() => fake.marker('Hospital').pick());
    await user.click(within(panel()).getByText('Hospital'));
    await user.click(searchBox());
    await user.click(
      screen.getByRole('list', { name: 'Filter the map by category' }),
    );

    expect(within(panel()).getByText('Hospital')).toBeVisible();
    expect(fake.marker('Hospital').look).toBe('selected');
  });

  // Google reports map clicks itself, and skips the click at the end of a drag.
  it('leaves clicks on the map to Google', async () => {
    const user = userEvent.setup();
    await show();
    act(() => fake.marker('Hospital').pick());
    await user.click(fake.map().element);

    expect(fake.marker('Hospital').look).toBe('selected');
  });

  it('moves focus to the legend when Escape empties a focused panel', async () => {
    const user = userEvent.setup();
    await show();
    act(() => fake.marker('Hospital').pick());
    act(() => panel().focus());
    expect(panel()).toHaveFocus();

    await user.keyboard('{Escape}');

    expect(panel()).toHaveAttribute('data-view', 'resting');
    expect(legendEntry('Solar')).toHaveFocus();
  });

  it('returns to the resting prompt on Escape', async () => {
    const user = userEvent.setup();
    await show();
    await user.click(legendEntry('Battery'));
    await user.keyboard('{Escape}');

    expect(panel()).toHaveTextContent(copy.restingPrompt);
    expect(legendEntry('Battery')).toHaveAttribute('aria-pressed', 'false');
    for (const marker of fake.markers) expect(marker.map).toBe(fake.map());
  });

  it('keeps the selection while the visitor pans and zooms', async () => {
    await show();
    act(() => fake.marker('Hospital').pick());
    act(() => {
      for (const name of [
        'dragstart',
        'drag',
        'dragend',
        'zoom_changed',
        'center_changed',
        'bounds_changed',
        'idle',
      ])
        fake.map().trigger(name);
    });

    expect(within(panel()).getByText('Hospital')).toBeVisible();
    expect(fake.marker('Hospital').look).toBe('selected');
  });
});

describe('Projects map search (AC-9.3, AC-9.9)', () => {
  const searchFor = async (text: string) => {
    const user = userEvent.setup();
    await user.type(searchBox(), text);
    return user;
  };

  it('zooms to a searched project and shows it as a click would', async () => {
    await show();
    const user = await searchFor('cell');

    await user.click(screen.getByRole('option', { name: /Hospital/ }));

    expect(within(panel()).getByText('Hospital')).toBeVisible();
    expect(fake.marker('Hospital').look).toBe('selected');
    // With no size in the test DOM, nothing covers the map, so the marker lands in the middle.
    expect(fake.map().center?.lat).toBeCloseTo(35, 9);
    expect(fake.map().center?.lng).toBeCloseTo(-90, 9);
    // Google gets plain coordinates, without the geopoint's `_type`.
    expect(fake.marker('Hospital').position).toEqual({ lat: 35, lng: -90 });
  });

  // A browser runs React's update between listeners for a real click, so the list is gone
  // before the click reaches the page. The body listener does the same here.
  it('keeps a pick from the list, which closes before the click reaches the page', async () => {
    await show();
    await searchFor('cell');
    const row = within(
      screen.getByRole('option', { name: /Hospital/ }),
    ).getByText('Hospital');
    const flush = () => flushSync(() => {});
    document.body.addEventListener('click', flush, { once: true });

    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(row.isConnected).toBe(false);

    await waitFor(() =>
      expect(within(panel()).getByText('Hospital')).toBeVisible(),
    );
    expect(fake.marker('Hospital').look).toBe('selected');
  });

  it('clears a legend filter that hides the picked project', async () => {
    await show();
    const user = userEvent.setup();
    await user.click(legendEntry('Solar'));
    expect(fake.marker('Hospital').look).toBe('hidden');

    await searchFor('cell');
    await user.click(screen.getByRole('option', { name: /Hospital/ }));

    expect(legendEntry('Solar')).toHaveAttribute('aria-pressed', 'false');
    expect(fake.marker('Hospital').look).toBe('selected');
    expect(fake.marker('School District').look).toBe('dimmed');
  });

  it('still selects a searched project when Google Maps fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    loadMapsMock.mockRejectedValue(new Error('RefererNotAllowedMapError'));
    render(<Projects page={{ id: 'projects' }} casestudies={casestudies} />);
    const user = await searchFor('sun');

    await user.click(screen.getByRole('option', { name: /School District/ }));

    expect(within(panel()).getByText('School District')).toBeVisible();
  });

  it('counts a project under the state its pin falls in, as the shading does', async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Kansas' },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [-92, 33],
                  [-88, 33],
                  [-88, 37],
                  [-92, 37],
                  [-92, 33],
                ],
              ],
            },
          },
        ],
      } satisfies StateOutlines),
    );
    await show();
    await searchFor('kansas');

    // Cell Bank has no State field. Its pin at 35, -90 sits inside the Kansas outline.
    expect(screen.getByRole('option', { name: /^Kansas/ })).toHaveTextContent(
      '1 project',
    );
  });

  it('sends no request to Sanity, only the map files', async () => {
    await show();
    const user = await searchFor('farm');
    await user.click(screen.getByRole('option', { name: /School District/ }));

    // The pick zooms in far enough to load the county lines (AC-2.15).
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
        STATE_OUTLINES_URL,
        COUNTY_LINES_URL,
      ]),
    );
  });
});

describe('Projects map Escape with the search (AC-9.7)', () => {
  it('keeps the selection on an Escape that the search already handled', async () => {
    await show();
    act(() => fake.marker('Hospital').pick());

    const handled = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true,
    });
    handled.preventDefault();
    act(() => {
      document.dispatchEvent(handled);
    });
    expect(within(panel()).getByText('Hospital')).toBeVisible();

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(within(panel()).queryByText('Hospital')).toBeNull();
  });
});

describe('Projects map category preview', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setupIntersectionMocking(vi.fn);
  });

  afterEach(() => {
    destroyIntersectionMocking();
    vi.useRealTimers();
  });

  const step = () =>
    act(() => {
      vi.advanceTimersByTime(PREVIEW_STEP_MS);
    });
  /** Puts the map on screen. Act applies the state change at once. */
  const onScreen = () =>
    act(() => {
      mockAllIsIntersecting(true);
    });

  it('shows each category on its own, then the full map, without a selection', async () => {
    await show();
    onScreen();

    // The test map has Solar and Battery projects, so the preview shows those two.
    expect(fake.marker('School District').map).toBe(fake.map());
    expect(fake.marker('University').map).toBe(fake.map());
    expect(fake.marker('Hospital').map).toBeNull();
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'filter');
    // The preview is a look. No entry is pressed, and the panel stays at rest.
    expect(legendEntry('Solar')).toHaveAttribute('aria-pressed', 'false');
    expect(panel()).toHaveAttribute('data-view', 'resting');

    step();
    expect(fake.marker('Hospital').map).toBe(fake.map());
    expect(fake.marker('School District').map).toBeNull();
    expect(legendEntry('Battery')).toHaveAttribute('data-look', 'filter');

    // It goes round again, until its last pass ends.
    step();
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'filter');
    for (let loop = 1; loop < PREVIEW_LOOPS; loop++) {
      step();
      step();
    }
    for (const marker of fake.markers) {
      expect(marker.map).toBe(fake.map());
      expect(marker.look).toBe('normal');
    }
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'normal');
  });

  it("shows a legend click's category at once, never the preview's in between (AC-2.14)", async () => {
    await show();
    onScreen();
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'filter');

    // The press holds the preview, and the release ends it only a task later.
    act(() => {
      fireEvent.pointerEnter(legendEntry('Battery'));
      fireEvent.pointerDown(legendEntry('Battery'));
      fireEvent.pointerUp(legendEntry('Battery'));
      fireEvent.click(legendEntry('Battery'));
    });

    expect(legendEntry('Battery')).toHaveAttribute('data-look', 'filter');
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'faded');
    expect(fake.marker('Hospital').map).toBe(fake.map());
    expect(fake.marker('School District').map).toBeNull();
  });

  it('shows Upcoming after the categories while a state is purple, then loops (D-61)', async () => {
    await showWithPurple();
    onScreen();
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'filter');

    step();
    step();
    const upcoming = upcomingEntry();
    expect(upcoming).toHaveAttribute('data-look', 'filter');
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'faded');
    for (const marker of fake.markers) expect(marker.map).toBeNull();

    step();
    expect(legendEntry('Solar')).toHaveAttribute('data-look', 'filter');
    expect(upcoming).toHaveAttribute('data-look', 'faded');
  });

  it('ends when the visitor picks a marker, and shows the pick', async () => {
    await show();
    onScreen();
    act(() => {
      fireEvent.pointerDown(fake.map().element);
    });
    // The look holds through the press, so the click lands on the marker the visitor saw.
    expect(fake.marker('Hospital').map).toBeNull();

    act(() => {
      fireEvent.pointerUp(window);
      fake.marker('School District').pick();
    });
    act(() => {
      vi.advanceTimersByTime(0);
    });

    expect(fake.marker('School District').look).toBe('selected');
    expect(fake.marker('Hospital').map).toBe(fake.map());
    expect(within(panel()).getByText('School District')).toBeVisible();
  });
});

describe('Projects map pipeline (D-61)', () => {
  it('fills a pipeline state in purple and keeps its projects off the map and out of search', async () => {
    await showWithPurple();
    expect(fake.map().data.styleOf({ name: 'Eastland' })).toMatchObject({
      fillColor: PIPELINE_SHADE,
      fillOpacity: 1,
    });

    expect(upcomingEntry()).toBeVisible();

    await userEvent.setup().type(searchBox(), 'fire station');
    expect(screen.queryByRole('option', { name: /Fire Station/ })).toBeNull();
  });

  it('lists Upcoming with the other entries before the state outlines load', () => {
    // The server finds the purple states, so the entry never waits for the outlines (D-61).
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    render(
      <Projects
        page={{ id: 'projects' }}
        casestudies={[...casestudies, upcomingSite]}
        projectMap={copy}
        upcoming
      />,
    );
    expect(upcomingEntry()).toBeVisible();
  });

  it('lists no Upcoming entry when the server finds no purple state', async () => {
    // These outlines would turn Eastland purple. The server's answer still decides the legend.
    fetchMock.mockImplementation(async () =>
      Response.json({
        ...outlines,
        features: [...outlines.features, eastland],
      }),
    );
    render(
      <Projects
        page={{ id: 'projects' }}
        casestudies={[...casestudies, upcomingSite]}
        projectMap={copy}
        upcoming={false}
      />,
    );
    await waitFor(() => expect(fake.markers).toHaveLength(3));
    expect(upcomingEntry()).toBeNull();
  });
});

describe('Projects map loading', () => {
  it('draws the state outlines from the outlines file', async () => {
    await show();
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(STATE_OUTLINES_URL);
    expect(fake.map().data.added).toEqual([outlines]);
  });

  it('keeps the section anchor for in-page links', async () => {
    await show();
    expect(document.getElementById('projects')?.tagName).toBe('SECTION');
  });

  it('still plots the markers when the outlines fail to load', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockResolvedValue(new Response('missing', { status: 404 }));
    await show();

    expect(fake.map().data.added).toEqual([]);
    expect(logged).toHaveBeenCalledWith(
      'The state outlines failed to load:',
      expect.any(Error),
    );
  });

  it('keeps the legend and the panel when Google Maps fails to load', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('The key is not allowed here.');
    loadMapsMock.mockRejectedValue(failure);
    render(
      <Projects
        page={{ id: 'projects' }}
        casestudies={casestudies}
        projectMap={copy}
      />,
    );

    await waitFor(() =>
      expect(logged).toHaveBeenCalledWith(
        'The projects map failed to load:',
        failure,
      ),
    );
    expect(legendEntry('Battery')).toBeVisible();
    expect(panel()).toHaveTextContent(copy.restingPrompt);
  });

  it('takes the markers off the map when the section unmounts', async () => {
    const { unmount } = await show();
    unmount();
    for (const marker of fake.markers) expect(marker.map).toBeNull();
  });

  it('draws no map when the section unmounts before Google Maps loads', async () => {
    let finish: (libraries: MapsLibraries) => void = () => {};
    loadMapsMock.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { unmount } = render(
      <Projects
        page={{ id: 'projects' }}
        casestudies={casestudies}
        projectMap={copy}
      />,
    );
    unmount();
    await act(async () => finish(fake.libraries));

    expect(fake.maps).toHaveLength(0);
  });
});
