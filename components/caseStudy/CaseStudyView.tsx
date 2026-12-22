'use client';

import NewsBody from '@/components/NewsBody';
import type { CaptionedImage } from '@/components/SanityImage';
import type { CaseStudyStat } from '@/lib/caseStudies';
import type { StateShape } from '@/lib/mapProjects/stateShape';
import CaseStudyFacts from './CaseStudyFacts';
import CaseStudyHeader from './CaseStudyHeader';
import { CASE_STUDY_COLUMN } from './layout';

export interface CaseStudyViewData {
  title: string;
  headerStyle?: 'panel' | 'photo' | null;
  heroImage?: CaptionedImage;
  stats: readonly CaseStudyStat[];
  stateShape: StateShape | null;
  /** The editor's map image, which replaces the drawn state map. */
  mapImage?: CaptionedImage;
  partner?: { name?: string | null; logo?: CaptionedImage } | null;
  body?: unknown;
}

/**
 * A case study in William's V3 template (AC-5.3, D-62): the header, the stats strip with the
 * state map, the partner, then the rich body. The body keeps every News block, so editors write
 * the Project, Challenge, and Results sections there, and can change them later.
 */
export default function CaseStudyView({
  slug,
  caseStudy,
}: {
  slug: string;
  caseStudy: CaseStudyViewData;
}) {
  return (
    <main className="bg-white pt-[var(--header-height,100px)] pb-20">
      <article>
        <CaseStudyHeader
          slug={slug}
          title={caseStudy.title}
          headerStyle={caseStudy.headerStyle}
          heroImage={caseStudy.heroImage}
        />
        <CaseStudyFacts
          stats={caseStudy.stats}
          stateShape={caseStudy.stateShape}
          mapImage={caseStudy.mapImage}
          partner={caseStudy.partner}
        />
        {caseStudy.body ? (
          <div className={`${CASE_STUDY_COLUMN} mt-10`}>
            {/* Headings read as the template's uppercase navy section titles, such as PROJECT:. */}
            <div className="prose prose-lg prose-case max-w-none prose-headings:font-sans prose-headings:font-bold prose-headings:uppercase prose-h2:mt-12 prose-h2:mb-4 prose-h2:text-h3 prose-p:leading-relaxed prose-li:my-1 prose-a:font-medium hover:prose-a:text-accent prose-strong:font-semibold tablet:prose-p:text-justify tablet:prose-p:hyphens-auto">
              <NewsBody value={caseStudy.body} />
            </div>
          </div>
        ) : null}
      </article>
    </main>
  );
}
