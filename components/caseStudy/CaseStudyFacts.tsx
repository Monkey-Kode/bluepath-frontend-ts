import SanityImage from '@/components/SanityImage';
import { clean } from '@/lib/mapProjects/display';
import type { CaseStudyViewData } from './CaseStudyView';
import { CASE_STUDY_COLUMN } from './layout';
import StateMap from './StateMap';

type CaseStudyFactsProps = Pick<
  CaseStudyViewData,
  'stats' | 'stateShape' | 'mapImage' | 'partner'
>;

/**
 * The map's spot: at the right, from the strip's top down, and under the strip on phones. The
 * strip's clip makes it paint after unpositioned boxes, so `relative` keeps the map above the gray.
 */
const MAP_PLACE =
  'relative col-span-2 row-start-2 mt-4 tablet:col-span-1 tablet:col-start-2 tablet:row-span-2 tablet:row-start-1 tablet:mt-3';

/**
 * The template's band under the header (AC-5.3, D-62). The stats sit in a gray strip that spans
 * the page. The state map sits at the right, from the strip's top down beside the partner. On
 * phones each takes its own full-width row: the stats, the map, then the partner. An editor's
 * map image replaces the drawn map. It takes the drawn map's width plus the margin for the place,
 * because the image carries its own place name.
 */
export default function CaseStudyFacts({
  stats,
  stateShape,
  mapImage,
  partner,
}: CaseStudyFactsProps) {
  const name = clean(partner?.name);
  const logo = partner?.logo?.asset?._id ? partner.logo : null;
  const mapPicture = mapImage?.asset?._id ? mapImage : null;
  if (stats.length === 0 && !stateShape && !mapPicture && !name && !logo)
    return null;

  return (
    <div
      className={`${CASE_STUDY_COLUMN} grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6`}
    >
      {stats.length > 0 && (
        // The shadow and the clip stretch the strip's gray across the page, at the strip's height.
        <dl className="col-span-2 m-0 flex flex-wrap bg-surface text-case-navy shadow-[0_0_0_100vmax_var(--color-surface)] [clip-path:inset(0_-100vmax)] tablet:col-span-1">
          {stats.map(({ label, value }) => (
            <div
              key={`${label}-${value}`}
              className="flex min-h-[4.5rem] flex-1 flex-col items-center justify-center border-r-2 border-white px-4 py-3 text-center font-sans text-fine uppercase tablet:flex-none tablet:px-8"
            >
              <dt>{label}</dt>
              <dd className="m-0">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {mapPicture ? (
        <figure className={`${MAP_PLACE} m-0 w-60 tablet:w-104`}>
          <SanityImage
            className="block h-auto w-full"
            image={mapPicture}
            alt={mapPicture.alt}
            width={832}
          />
        </figure>
      ) : (
        stateShape && (
          <StateMap
            shape={stateShape}
            className={`${MAP_PLACE} w-36 tablet:w-72`}
          />
        )
      )}
      {(name || logo) && (
        <p className="col-span-2 row-start-3 m-0 mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 font-sans text-h3 font-bold text-case-navy uppercase tablet:col-span-1 tablet:col-start-1 tablet:row-start-2">
          <span>Partner:</span>
          {logo ? (
            <SanityImage
              className="h-7 w-auto max-w-full object-contain tablet:h-9"
              image={logo}
              alt={name}
              height={72}
            />
          ) : (
            <span>{name}</span>
          )}
        </p>
      )}
    </div>
  );
}
