import { twMerge } from 'tailwind-merge';
import { SHADES } from '@/lib/mapProjects/shading';
import { MAP_OVERLAY } from './overlay';

/**
 * The "Projects per state" key (FR-003, AC-2.2). Its steps are the map's own shades, darkest
 * first, so the key and the map always agree. The shades scale to the busiest state, so the ends
 * read "Fewer projects" and "More projects" rather than counts (D-57). It sits on the map. Below
 * 800 px, the title sits over one row of the scale, so the words clear the zoom buttons. Below
 * 360 px, the steps narrow so that row still fits. From 800 px, it is the design's block.
 */
export default function MapKey({ className }: { className?: string }) {
  return (
    <div
      data-map-key
      className={twMerge(
        MAP_OVERLAY,
        // tailwind-merge reads text-micro as a color, so the text color sits on the title.
        'flex flex-wrap items-center gap-x-2 gap-y-0.5 whitespace-nowrap px-2 py-1 text-micro tablet:grid tablet:grid-cols-2 tablet:gap-x-0 tablet:gap-y-1 tablet:p-2',
        className,
      )}
    >
      <p className="basis-full text-legend tablet:col-span-2">
        Projects per state
      </p>
      <span className="sr-only">
        Darker states have fewer projects. The lightest state has the most
        projects.
      </span>
      <span
        aria-hidden="true"
        className="text-legend-faded tablet:col-start-1 tablet:row-start-3"
      >
        Fewer projects
      </span>
      <span
        aria-hidden="true"
        className="flex tablet:col-span-2 tablet:row-start-2"
      >
        {SHADES.map((color) => (
          <span
            key={color}
            className="h-2.5 w-2 min-[22.5rem]:w-3.5 tablet:w-7"
            style={{ backgroundColor: color }}
          />
        ))}
      </span>
      <span
        aria-hidden="true"
        className="text-legend-faded tablet:col-start-2 tablet:row-start-3 tablet:justify-self-end"
      >
        More projects
      </span>
    </div>
  );
}
