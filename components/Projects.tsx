'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { twMerge } from 'tailwind-merge';
import MapKey from '@/components/projectMap/MapKey';
import MapLegend from '@/components/projectMap/MapLegend';
import MapPanel from '@/components/projectMap/MapPanel';
import MapSearch from '@/components/projectMap/MapSearch';
import {
  previewCategories,
  useCategoryPreview,
} from '@/components/projectMap/useCategoryPreview';
import { NO_PADDING, paddingAround } from '@/lib/mapProjects/camera';
import {
  createMapLayer,
  type FocusTarget,
  type MapLayer,
} from '@/lib/mapProjects/mapLayer';
import {
  loadCountyLines,
  loadStateOutlines,
  type StateOutlines,
} from '@/lib/mapProjects/outlines';
import { splitPipeline } from '@/lib/mapProjects/pipeline';
import type { ProjectResult } from '@/lib/mapProjects/search';
import {
  idle,
  type LegendKey,
  type Look,
  panelView,
  select,
} from '@/lib/mapProjects/selection';
import { loadMaps } from '@/lib/mapsLoader';
import type {
  CasestudiesQueryResult,
  PageBySlugQueryResult,
  ProjectMapQueryResult,
} from '@/sanity.types';

interface ProjectsProps {
  page: Pick<NonNullable<PageBySlugQueryResult>, 'id'>;
  casestudies: CasestudiesQueryResult;
  /** The Studio's Project Map item, with the resting prompt. A home section passes none. */
  projectMap?: ProjectMapQueryResult;
  /**
   * Whether a state is purple, which lists Upcoming in the legend. The server works it out, so
   * the entry shows with the others before the outlines load (D-61).
   */
  upcoming?: boolean;
  fullHeight?: boolean;
}

/** The map's open area keeps this gap from the map's sides. */
const SIDE_GAP = 16;

/** How far the search, panel, key, and legend reach over the map's top, right, and bottom. */
const overlayPadding = (map: HTMLElement, overlay: HTMLElement) =>
  paddingAround(
    map.getBoundingClientRect(),
    [...overlay.children].map((part) => part.getBoundingClientRect()),
    SIDE_GAP,
  );

/** Moves keyboard focus to the legend's first entry, when the control that held it goes away. */
const focusLegend = (overlay: HTMLElement | null) =>
  overlay
    ?.querySelector<HTMLButtonElement>('[data-map-legend] button')
    ?.focus();

/** Clicks here keep the selection. Google reports clicks on the map itself (AC-2.6). */
const KEEPS_SELECTION =
  '[data-map-root], [data-map-legend], [data-map-panel], [data-map-search]';

/**
 * The projects map with its search, panel, key, and legend on top (FR-002 to FR-006). The map
 * fills the screen under the header, as in the design (AC-2.9). This component owns the
 * selection. The map layer draws it on Google's map.
 */
function Projects({
  page,
  casestudies,
  projectMap = null,
  upcoming = false,
  fullHeight = false,
}: ProjectsProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [layer, setLayer] = useState<MapLayer | null>(null);
  const [outlines, setOutlines] = useState<StateOutlines | null>(null);
  const [selection, dispatch] = useReducer(select, idle);
  // Pipeline projects only fill their state, so the rest of the map never sees them (D-61).
  const { built, pipeline } = useMemo(
    () => splitPipeline(casestudies),
    [casestudies],
  );

  useEffect(() => {
    const element = mapRef.current;
    if (!element) return;
    let cancelled = false;
    let created: MapLayer | null = null;
    // Without the outlines, the map still shows its markers.
    const outlines = loadStateOutlines().catch((error: unknown) => {
      console.error('The state outlines failed to load:', error);
      return null;
    });
    // State search uses them even when Google Maps fails.
    outlines.then((loaded) => {
      if (!cancelled) setOutlines(loaded);
    });
    Promise.all([loadMaps(), outlines])
      .then(([libraries, stateOutlines]) => {
        if (cancelled) return;
        created = createMapLayer(element, libraries, {
          projects: built,
          pipeline,
          outlines: stateOutlines,
          onPickMarker: (project) => dispatch({ type: 'pickMarker', project }),
          onClickMap: () => dispatch({ type: 'clickMap' }),
          padding: () =>
            overlayRef.current
              ? overlayPadding(element, overlayRef.current)
              : NO_PADDING,
          loadCountyLines,
        });
        setLayer(created);
      })
      // The legend and the panel still work without the map.
      .catch((error: unknown) => {
        console.error('The projects map failed to load:', error);
      });
    return () => {
      cancelled = true;
      created?.destroy();
      setLayer(null);
    };
  }, [built, pipeline]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The search's first Escape only closes its list (AC-9.7).
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // An emptied panel takes no Tab stop, so focus on it would fall to the page.
      if (
        document.activeElement instanceof Element &&
        document.activeElement.closest('[data-map-panel]')
      )
        focusLegend(overlayRef.current);
      dispatch({ type: 'escape' });
    };
    // The legend has no "all" entry, so a click anywhere else turns a filter off (AC-2.6).
    // The path is the one the click took. React may already have removed the clicked element,
    // such as a search result, by the time the click reaches the document.
    const onClick = (event: MouseEvent) => {
      const kept = event
        .composedPath()
        .some(
          (node) => node instanceof Element && node.matches(KEEPS_SELECTION),
        );
      if (!kept) dispatch({ type: 'clickAway' });
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onClick);
    };
  }, []);

  // The preview shows Upcoming after the categories, as the legend lists it.
  const categories = useMemo<LegendKey[]>(
    () =>
      upcoming
        ? [...previewCategories(built), 'upcoming']
        : previewCategories(built),
    [built, upcoming],
  );
  const { preview, stop: stopPreview } = useCategoryPreview(
    sectionRef,
    categories,
    layer !== null,
  );
  // A legend entry under the pointer shows its category the way the preview does (AC-2.14).
  const [hovered, setHovered] = useState<LegendKey | null>(null);
  const showing = hovered ?? preview;
  // The preview and a hovered entry only change the look. The selection stays as it was, so a
  // picked project keeps its marker and its panel.
  const shown = useMemo<Look>(
    () => (showing ? { ...selection, filter: showing } : selection),
    [showing, selection],
  );
  useEffect(() => {
    layer?.show(shown);
  }, [layer, shown]);

  // A search moves the map after the panel renders, so the map frames the pick in the area that
  // the panel leaves open. Without the map, a pick still selects the project and fills the panel
  // (AC-9.3).
  const [target, setTarget] = useState<FocusTarget | null>(null);
  useEffect(() => {
    if (!layer || !target) return;
    layer.focus(target);
    setTarget(null);
  }, [layer, target]);
  const pickResult = useCallback(({ id, category }: ProjectResult) => {
    dispatch({ type: 'pickResult', project: { id, category } });
    setTarget({ kind: 'project', id });
  }, []);

  const view = panelView(selection);
  const picked =
    view.kind === 'project'
      ? built.find((project) => project.id === view.id)
      : undefined;

  return (
    <section
      ref={sectionRef}
      id={page.id}
      className={twMerge(
        // From 800 px, the map always holds the stacked UI and some open map. A shorter screen
        // scrolls the page instead (AC-2.9).
        'relative h-svh min-h-[32rem] w-full tablet:min-h-[calc(var(--header-height,100px)+30rem)]',
        // Off home (/projects), the map starts under the fixed header. A home box needs no offset.
        !fullHeight && 'pt-[var(--header-height,100px)]',
      )}
    >
      <div className="relative size-full">
        <div ref={mapRef} data-map-root className="absolute inset-0" />
        {/*
         * The UI sits on top of the map in a grid that lets clicks through its gaps. The search
         * sits at the top, full width below 800 px and top right from 800 px. The category legend
         * sits at the bottom. The panel grows up over the map, so the parts under it never move
         * (AC-2.7). Below 800 px, the key lies flat between the panel and the legend, and all
         * three stay left of Google's zoom buttons (D-60). From 800 px, the panel rests on the
         * legend and spans the row, and the key stands centered at the row's right end (D-63).
         * The key's margins keep it clear of the zoom buttons. The middle row can shrink below the
         * key, so the key's height cap holds and the legend stays on the map. The bottom row
         * clears Google's logo and attribution (AC-2.9, D-60).
         */}
        <div
          ref={overlayRef}
          className="pointer-events-none absolute inset-0 grid grid-cols-[minmax(0,1fr)_2.75rem] grid-rows-[auto_1fr_auto_auto_auto] gap-x-2 gap-y-1 p-3 pb-8 [grid-template-areas:'search_search'_'._.'_'panel_.'_'key_.'_'legend_.'] tablet:grid-cols-[minmax(0,1fr)_auto] tablet:grid-rows-[auto_minmax(0,1fr)_auto] tablet:gap-x-3 tablet:p-4 tablet:pb-8 tablet:[grid-template-areas:'._search'_'panel_panel'_'legend_legend']"
        >
          <MapSearch
            projects={built}
            onPickProject={pickResult}
            outlines={outlines}
            onFocus={setTarget}
            // The results list hangs over the map and the panel, so the search draws above them.
            className="pointer-events-auto z-10 [grid-area:search] tablet:justify-self-end"
          />
          <MapLegend
            selection={selection}
            shown={shown}
            onPick={(category) => {
              // A click shows its result at once, even with the pointer still on the entry or
              // the preview holding a category through the press.
              setHovered(null);
              stopPreview();
              dispatch({ type: 'pickLegend', category });
            }}
            onHover={setHovered}
            upcoming={upcoming}
            // It sits centered at the bottom, under the key below 800 px. There, it stays left of
            // the zoom buttons. It still follows the search in the page, so Tab goes from the
            // legend to the panel (AC-2.3, AC-2.8, D-60).
            className="pointer-events-auto [grid-area:legend] justify-self-center"
          />
          {/*
           * The panel follows the legend in the page, so Tab moves from a legend entry to the
           * picked project (AC-2.8). On screen, the panel rests on the key below 800 px and on
           * the legend from 800 px.
           */}
          <MapPanel
            view={view}
            project={picked}
            copy={projectMap}
            className="pointer-events-auto self-end [grid-area:panel] justify-self-center"
          />
          {/*
           * Below 800 px, the key lies flat under the panel (D-60). From 800 px, it stands
           * centered at the right side and takes width from the map. Its larger bottom margin
           * clears the zoom buttons (D-63). Its height cap leaves room for both margins, 2.5rem
           * and 3rem.
           */}
          <MapKey className="pointer-events-auto [grid-area:key] tablet:mt-10 tablet:mb-12 tablet:max-h-[calc(100%-5.5rem)] tablet:self-center tablet:justify-self-end tablet:[grid-area:panel]" />
        </div>
      </div>
    </section>
  );
}

export default Projects;
