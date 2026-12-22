'use client';

import SanityImage from '@/components/SanityImage';
import ViewTransition from '@/components/ViewTransition';
import { mediaTransitionName, titleTransitionName } from '@/lib/articles';
import type { CaseStudyViewData } from './CaseStudyView';
import { COLUMN_INSET } from './layout';

type CaseStudyHeaderProps = Pick<
  CaseStudyViewData,
  'title' | 'headerStyle' | 'heroImage'
> & { slug: string };

/**
 * The case study's header, in one of William's two V3 layouts (D-62). The blue panel sets the
 * title on the template's blue beside the photo. The photo header sets it over the photo, on a
 * dark tint that keeps white text readable on a bright roof or sky. The editor picks one. Without
 * a photo, the page uses the blue panel. The title and the photo morph from the archive card,
 * as News does (AC-5.2).
 */
export default function CaseStudyHeader({
  slug,
  title,
  headerStyle,
  heroImage,
}: CaseStudyHeaderProps) {
  const photo = heroImage?.asset?._id ? heroImage : null;
  const onPhoto = headerStyle === 'photo' && photo !== null;

  const heading = (
    <>
      <p
        className={`m-0 font-sans text-h2 font-bold tracking-tight ${onPhoto ? 'text-white' : 'text-case-navy'}`}
      >
        Case Study:
      </p>
      <ViewTransition
        name={titleTransitionName('caseStudy', slug)}
        share="morph"
      >
        <h1 className="m-0 mt-3 max-w-xl font-sans text-display font-bold text-balance text-white uppercase">
          {title}
        </h1>
      </ViewTransition>
    </>
  );

  const figure = photo && (
    <ViewTransition
      name={mediaTransitionName('caseStudy', slug)}
      share="morph-media"
    >
      <figure
        className={
          onPhoto
            ? 'absolute inset-0 m-0'
            : 'relative m-0 min-h-56 tablet:min-h-0'
        }
      >
        <SanityImage
          className="absolute inset-0 size-full object-cover"
          image={photo}
          alt={title}
          width={1440}
        />
        {onPhoto && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-black/50 tablet:bg-transparent tablet:bg-linear-to-r tablet:from-black/70 tablet:via-black/45 tablet:to-black/10"
          />
        )}
        {photo.caption && (
          <figcaption className="absolute right-0 bottom-0 bg-black/60 px-2 py-1 font-sans text-micro text-white">
            {photo.caption}
          </figcaption>
        )}
      </figure>
    </ViewTransition>
  );

  if (onPhoto) {
    return (
      <header data-header="photo" className="relative isolate">
        <div
          className={`relative z-10 flex min-h-[22rem] flex-col justify-center px-5 py-12 tablet:min-h-[30rem] tablet:pr-10 ${COLUMN_INSET}`}
        >
          {heading}
        </div>
        {figure}
      </header>
    );
  }

  return (
    <header
      data-header="panel"
      className={`grid ${photo ? 'tablet:grid-cols-2' : ''}`}
    >
      <div
        className={`flex flex-col justify-center bg-case-blue px-5 py-10 tablet:min-h-[26rem] tablet:py-14 tablet:pr-10 ${COLUMN_INSET}`}
      >
        {heading}
      </div>
      {figure}
    </header>
  );
}
