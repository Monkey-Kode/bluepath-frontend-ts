import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { stegaClean } from 'next-sanity';

import CaseStudyView from '@/components/caseStudy/CaseStudyView';
import SiteFooter from '@/components/SiteFooter';
import SiteHeader from '@/components/SiteHeader';
import { articleMetadata } from '@/lib/articles';
import { caseStudyStats, caseStudyTitle } from '@/lib/caseStudies';
import { detailedOutlines } from '@/lib/mapProjects/serverOutlines';
import { stateShape } from '@/lib/mapProjects/stateShape';
import { sanityFetch } from '@/sanity/lib/live';
import {
  allCaseStudySlugsQuery,
  caseStudyBySlugQuery,
} from '@/sanity/lib/queries';

export async function generateStaticParams() {
  const { data } = await sanityFetch({
    query: allCaseStudySlugsQuery,
    perspective: 'published',
    stega: false,
  });
  return (data ?? []).flatMap((c) => (c.slug ? [{ slug: c.slug }] : []));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { data: caseStudy } = await sanityFetch({
    query: caseStudyBySlugQuery,
    params: { slug },
    stega: false,
  });
  if (!caseStudy) return {};
  return articleMetadata({ ...caseStudy, title: caseStudyTitle(caseStudy) });
}

export default async function CaseStudyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { data: caseStudy } = await sanityFetch({
    query: caseStudyBySlugQuery,
    params: { slug },
  });

  if (!caseStudy) notFound();
  const { project } = caseStudy;

  // The server draws the state map, so the browser loads no outlines for it (D-62).
  return (
    <div>
      <SiteHeader />
      <CaseStudyView
        slug={slug}
        caseStudy={{
          title: caseStudyTitle(caseStudy),
          // Draft mode hides edit markers in strings, so the choice needs cleaning first.
          headerStyle: stegaClean(caseStudy.headerStyle),
          heroImage: caseStudy.heroImage,
          stats: caseStudyStats(caseStudy),
          // Draft mode marks the project's city and state too, so the lookup needs them clean.
          stateShape:
            project && stateShape(detailedOutlines, stegaClean(project)),
          mapImage: caseStudy.mapImage,
          partner: caseStudy.partner,
          body: caseStudy.body,
        }}
      />
      <SiteFooter />
    </div>
  );
}
