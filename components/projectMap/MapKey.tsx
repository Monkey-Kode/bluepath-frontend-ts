import { twMerge } from 'tailwind-merge';
import { KEY_STEPS } from '@/lib/mapProjects/shading';
import { MAP_OVERLAY } from './overlay';

/**
 * The "Project density" key (FR-003, AC-2.2). Its steps are the base land and the map's own
 * shades, lightest first, so the key and the map always agree. Darker states have more projects.
 * The shades scale to the busiest state, so the ends read "Lower" and "Higher" rather than counts
 * (D-57, D-60). It sits at the map's bottom, with the category legend right under it. Below
 * 800 px, it fills the width left of the zoom buttons, and the bar stretches between its words.
 * From 800 px, the bar keeps a fixed, larger size.
 */
export default function MapKey({ className }: { className?: string }) {
  return (
    <div
      data-map-key
      className={twMerge(
        MAP_OVERLAY,
        // tailwind-merge reads text-micro as a color, so the text color sits on each part.
        'grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-0.5 whitespace-nowrap px-2 py-1 text-micro tablet:grid-cols-[auto_auto_auto] tablet:gap-x-3 tablet:gap-y-1 tablet:px-4 tablet:py-2',
        className,
      )}
    >
      <p className="col-span-3 text-legend tablet:text-center tablet:text-sm">
        Project density
      </p>
      <span className="sr-only">
        Darker states have more projects. States with no projects keep the map's
        base color.
      </span>
      <span aria-hidden="true" className="text-legend-faded">
        Lower
      </span>
      <span aria-hidden="true" className="flex">
        {KEY_STEPS.map((color) => (
          <span
            key={color}
            className="h-2.5 flex-1 tablet:h-3 tablet:w-10 tablet:flex-none"
            style={{ backgroundColor: color }}
          />
        ))}
      </span>
      <span aria-hidden="true" className="text-legend-faded">
        Higher
      </span>
    </div>
  );
}
