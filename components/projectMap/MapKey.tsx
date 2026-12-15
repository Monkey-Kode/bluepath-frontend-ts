import { twMerge } from 'tailwind-merge';
import { KEY_STEPS } from '@/lib/mapProjects/shading';
import { MAP_OVERLAY } from './overlay';

/**
 * The "Project density" key (FR-003, AC-2.2). Its steps are the base land and the map's own
 * shades, so the key and the map always agree. Darker states have more projects. The shades scale
 * to the busiest state, so the ends read "Higher" and "Lower" rather than counts (D-57, D-60).
 * Below 800 px, the key lies flat: the title on top, then "Lower", the bar, and "Higher" (D-60).
 * The client asked on Dec 15 for an upright bar at the map's right side from 800 px (D-63). There,
 * the bar runs from the darkest shade at "Higher" down to the base land at "Lower". The title
 * stands upright to its right and reads top to bottom. On a short screen, the bar gives up height
 * first.
 */
export default function MapKey({ className }: { className?: string }) {
  return (
    <div
      data-map-key
      className={twMerge(
        MAP_OVERLAY,
        // tailwind-merge reads text-micro as a color, so the text color sits on each part.
        // The title comes first, so screen readers hear it first. From 800 px, row-reverse draws
        // it on the right.
        'flex flex-col gap-0.5 whitespace-nowrap px-2 py-1 text-micro tablet:flex-row-reverse tablet:items-center tablet:gap-2 tablet:px-3 tablet:py-3',
        className,
      )}
    >
      <p className="text-legend tablet:text-sm tablet:[writing-mode:vertical-rl]">
        Project density
      </p>
      <span className="sr-only">
        Darker states have more projects. States with no projects keep the map's
        base color.
      </span>
      {/*
       * From 800 px, column-reverse puts "Higher" and the darkest shade at the top, and the scale
       * stretches to the key's height, so a capped key shrinks the bar.
       */}
      <span
        aria-hidden="true"
        className="flex items-center gap-2 tablet:min-h-0 tablet:flex-col-reverse tablet:gap-1.5 tablet:self-stretch"
      >
        <span className="text-legend-faded">Lower</span>
        <span className="flex flex-1 tablet:min-h-0 tablet:flex-initial tablet:flex-col-reverse">
          {KEY_STEPS.map((color) => (
            <span
              key={color}
              className="h-2.5 flex-1 tablet:h-auto tablet:w-3 tablet:flex-[0_1_2.5rem]"
              style={{ backgroundColor: color }}
            />
          ))}
        </span>
        <span className="text-legend-faded">Higher</span>
      </span>
    </div>
  );
}
