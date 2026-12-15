'use client';

import { twMerge } from 'tailwind-merge';
import { CATEGORIES, type CategoryKey } from '@/lib/categories';
import {
  type LegendKey,
  type Look,
  legendLook,
  type Selection,
  upcomingLook,
} from '@/lib/mapProjects/selection';
import { PIPELINE_SHADE } from '@/lib/mapProjects/shading';
import { MAP_OVERLAY } from './overlay';
import Swatch from './Swatch';

interface MapLegendProps {
  /** The selection. It sets each entry's pressed state. */
  selection: Selection;
  /** What the entries look like, when the preview or a hovered entry differs from the selection. */
  shown?: Look;
  onPick: (category: CategoryKey) => void;
  /** The entry under the pointer, or null once the pointer leaves the legend. */
  onHover?: (key: LegendKey | null) => void;
  /** Whether a state is purple, which adds the Upcoming entry (D-61). */
  upcoming?: boolean;
  className?: string;
}

const ENTRY_TEXT =
  'text-[0.625rem] text-legend uppercase tracking-tight data-[look=faded]:font-light data-[look=faded]:text-legend-faded';

/**
 * The category legend, centered at the map's bottom, under the key below 800 px (FR-004, D-60,
 * D-63). Each entry is a toggle button. Its pressed state tells assistive tech which filter is on
 * (AC-2.8). A click outside the legend turns the filter off, so the legend needs no "all" entry
 * (AC-2.6). The entry under the pointer previews its category until the pointer leaves the
 * legend. Leaving the legend, not an entry, ends it, so the map doesn't flash in the gaps between
 * entries (AC-2.14). While a state is purple, an Upcoming entry ends the list. Upcoming projects
 * have no markers, so it is not a button and filters nothing. The preview and a hover still show
 * it the way they show a category (D-61).
 */
export default function MapLegend({
  selection,
  shown = selection,
  onPick,
  onHover,
  upcoming = false,
  className,
}: MapLegendProps) {
  const upcomingShown = upcomingLook(shown);
  return (
    // The entries share one row wherever it fits. On phones the legend sits left of the zoom
    // buttons. The four categories fit one row from 426 px, and Upcoming wraps to a second row up
    // to about 500 px. Below 426 px, the entries sit in rows of two (AC-2.3, D-60, D-61).
    <ul
      aria-label="Filter the map by category"
      data-map-legend
      onPointerLeave={() => onHover?.(null)}
      className={twMerge(
        MAP_OVERLAY,
        'grid w-fit grid-cols-2 justify-items-start gap-x-1.5 px-0.5 py-0.5 min-[26.625rem]:flex min-[26.625rem]:flex-wrap',
        className,
      )}
    >
      {CATEGORIES.map(({ key, label }) => {
        const look = legendLook(shown, key);
        return (
          <li key={key}>
            <button
              type="button"
              aria-pressed={legendLook(selection, key) === 'filter'}
              data-look={look}
              onClick={() => onPick(key)}
              onPointerEnter={() => onHover?.(key)}
              className={`group inline-flex min-h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm px-0.5 py-0.5 text-left ${ENTRY_TEXT} focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent data-[look=filter]:scale-110 motion-safe:transition`}
            >
              <Swatch category={key} faded={look === 'faded'} />
              <EntryLabel label={label} />
            </button>
          </li>
        );
      })}
      {upcoming && (
        <li onPointerEnter={() => onHover?.('upcoming')}>
          <span
            data-look={upcomingShown}
            className={`group inline-flex min-h-7 items-center gap-1 whitespace-nowrap px-0.5 py-0.5 ${ENTRY_TEXT} data-[look=filter]:scale-110 motion-safe:transition`}
          >
            {/* A square, because it marks states, not markers. */}
            <span
              aria-hidden="true"
              className={twMerge(
                'size-3 shrink-0 motion-safe:transition-opacity',
                upcomingShown === 'faded' && 'opacity-40',
              )}
              style={{ backgroundColor: PIPELINE_SHADE }}
            />
            <EntryLabel label="Upcoming" />
            <span className="sr-only">
              : Purple states have only upcoming projects.
            </span>
          </span>
        </li>
      )}
    </ul>
  );
}

/**
 * The entry's name. The chosen entry turns bold, so the difference never rests on color alone. The
 * hidden bold copy reserves the bold width, so bolding never shifts the row. A faded entry's light
 * weight reads lighter without changing its color (D-20).
 */
function EntryLabel({ label }: { label: string }) {
  return (
    <span className="grid">
      <span className="col-start-1 row-start-1 group-data-[look=filter]:font-bold group-data-[look=match]:font-bold">
        {label}
      </span>
      <span
        aria-hidden="true"
        className="invisible col-start-1 row-start-1 font-bold"
      >
        {label}
      </span>
    </span>
  );
}
