import { useId } from 'react';
import { twMerge } from 'tailwind-merge';
import type { StateShape } from '@/lib/mapProjects/stateShape';

/** A map pin 24 units square, with its tip at (12, 22). */
const PIN =
  'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z';

/**
 * The pin's size against the map's 200-unit longer side. The template's pin stands about 13% of
 * the state's width, and its place starts about 10% of the width past the pin's middle (D-62).
 */
const PIN_SCALE = 1.25;
const PLACE_GAP = 19;

/**
 * The project's state in the template's blue, with a pin at the project and the place beside it
 * (AC-5.3, D-62). The place names the figure, so the drawing itself stays hidden from screen
 * readers. The margin on the right holds a place that runs past the state's edge, as the
 * template's "Brockton, MA" does.
 */
export default function StateMap({
  shape,
  className,
}: {
  shape: StateShape;
  className?: string;
}) {
  const { width, height, pin, place } = shape;
  const captionId = useId();
  return (
    <figure
      aria-labelledby={captionId}
      className={twMerge('relative m-0 mr-24 tablet:mr-32', className)}
    >
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full overflow-visible"
      >
        <path d={shape.path} className="fill-case-blue" />
        {pin && (
          <path
            data-pin
            d={PIN}
            className="fill-case-navy stroke-black/50"
            strokeWidth={0.6}
            transform={`translate(${pin.x - 12 * PIN_SCALE} ${pin.y - 22 * PIN_SCALE}) scale(${PIN_SCALE})`}
          />
        )}
      </svg>
      {pin ? (
        // The place sits past the pin's head, its middle level with the pin's top, as in the
        // template.
        <figcaption
          id={captionId}
          className="absolute w-max max-w-24 -translate-y-1/2 font-sans text-fine leading-tight font-bold text-black tablet:max-w-32 tablet:text-lg"
          style={{
            left: `${((pin.x + PLACE_GAP) / width) * 100}%`,
            top: `${((pin.y - 20 * PIN_SCALE) / height) * 100}%`,
          }}
        >
          {place}
        </figcaption>
      ) : (
        <figcaption
          id={captionId}
          className="mt-2 text-center font-sans text-fine font-bold text-black"
        >
          {place}
        </figcaption>
      )}
    </figure>
  );
}
