'use client';

import { twMerge } from 'tailwind-merge';
import { CATEGORIES, type CategoryKey } from '@/lib/categories';
import { legendLook, type Selection } from '@/lib/mapProjects/selection';
import { MAP_OVERLAY } from './overlay';
import Swatch from './Swatch';

interface MapLegendProps {
  /** The selection. It sets each entry's pressed state. */
  selection: Selection;
  /** What the entries look like, when the category preview differs from the selection. */
  shown?: Selection;
  onPick: (category: CategoryKey) => void;
  /** The entry under the pointer, or null once the pointer leaves the legend. */
  onHover?: (category: CategoryKey | null) => void;
  className?: string;
}

/**
 * The category legend, right under the key at the map's bottom (FR-004, D-60). Each entry is a
 * toggle button. Its pressed state tells assistive tech which filter is on (AC-2.8). A click
 * outside the legend turns the filter off, so the legend needs no "all" entry (AC-2.6). The entry
 * under the pointer previews its category until the pointer leaves the legend. Leaving the legend,
 * not an entry, ends it, so the map doesn't flash in the gaps between entries (AC-2.14).
 */
export default function MapLegend({
  selection,
  shown = selection,
  onPick,
  onHover,
  className,
}: MapLegendProps) {
  return (
    // The entries share one row wherever it fits. On phones the legend sits left of the zoom
    // buttons, so one row fits from 426 px. Below that, they sit in two rows of two (AC-2.3, D-60).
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
              className="group inline-flex min-h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm px-0.5 py-0.5 text-left text-[0.625rem] text-legend uppercase tracking-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent data-[look=faded]:font-light data-[look=faded]:text-legend-faded data-[look=filter]:scale-110 motion-safe:transition"
            >
              <Swatch category={key} faded={look === 'faded'} />
              {/*
               * The chosen entry turns bold, so the difference never rests on color alone. The
               * hidden bold copy reserves the bold width, so bolding never shifts the row. A
               * faded entry's light weight reads lighter without changing its color (D-20).
               */}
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
            </button>
          </li>
        );
      })}
    </ul>
  );
}
