import { defineQuery } from 'next-sanity';

/**
 * GROQ queries, ported from the Gatsby GraphQL layer.
 *
 * Every query uses `defineQuery` so Sanity TypeGen emits a typed result in
 * `sanity.types.ts` (inline queries are skipped by typegen — keep them named).
 *
 * Image/portable-text/reference projections are intentionally lean here and
 * are expanded per-route during the page/component ports (spec §1.5–§1.7),
 * where the exact field needs of each component are concrete.
 */

const imageFields = /* groq */ `
  ...,
  "alt": coalesce(asset->altText, asset->originalFilename, ""),
  asset->{
    _id,
    url,
    metadata { lqip, dimensions }
  }
`;

export const settingsQuery = defineQuery(`
  *[_type == "siteSettings"][0]{
    name,
    description,
    logoDark{ ${imageFields} },
    logoLight{ ${imageFields} }
  }
`);

// `parent` is the parent item's _id. A sub-item shows only in its parent's dropdown (FR-001).
export const navigationQuery = defineQuery(`
  *[_type == "navigation"] | order(order asc){
    _id,
    name,
    linkType,
    jumpLinkId,
    url,
    header,
    footer,
    order,
    "page": page->{ _type, "slug": slug.current },
    "parent": parent._ref
  }
`);

export const addressesQuery = defineQuery(`
  *[_type == "address"] | order(order asc){
    _id,
    name,
    address,
    details,
    order,
    location
  }
`);

export const sitemapQuery = defineQuery(`
  *[_type in ["page", "event", "news", "caseStudy"] && defined(slug.current)]{
    _type,
    "slug": slug.current,
    _updatedAt
  }
`);

/* ---------- homepage ---------- */

export const homesectionsQuery = defineQuery(`
  *[_type == "homesections"] | order(order asc){
    _id,
    "id": _id,
    name,
    anchorId,
    order,
    sectionContent,
    sectionContentCTAjumpId,
    sectionContentCTAtext,
    sectionContentCTAurl,
    "sectionContentCTApageLink": sectionContentCTApageLink->{ "slug": slug.current },
    hidetitle,
    sectionHeading,
    sectionHeadingPosition,
    boxLocation,
    backgroundColor{ hex },
    background{ ${imageFields} },
    contentType->{ _id, name }
  }
`);

export const carouselQuery = defineQuery(`
  *[_type == "carousel"] | order(order asc){
    _id,
    "id": _id,
    _key,
    heading,
    content,
    firstLink, firstLinkId, firstLinkURL,
    secondLink, secondLinkId, secondLinkURL,
    boxLocation,
    order,
    image{ ${imageFields} }
  }
`);

export const homevideoQuery = defineQuery(`
  *[_type == "homevideo"]{
    _id,
    "id": _id,
    name,
    youtubeLink,
    video{ asset->{ url, originalFilename, mimeType } },
    mobileVideo{ asset->{ url, originalFilename, mimeType } },
    videoPoster{ ${imageFields} }
  }
`);

export const homeQuery = defineQuery(`
  *[_type == "home"][0]{
    _id,
    name,
    description,
    image{ ${imageFields} }
  }
`);

/* ---------- page ---------- */

export const allPageSlugsQuery = defineQuery(`
  *[_type == "page" && defined(slug.current)]{ "slug": slug.current }
`);

export const pageBySlugQuery = defineQuery(`
  *[_type == "page" && slug.current == $slug][0]{
    _id,
    _type,
    name,
    "slug": slug.current,
    Heading,
    boxLocation,
    "id": _id,
    richcontent,
    backgroundColor{ hex },
    background{ ${imageFields} },
    mobilebackground{ ${imageFields} },
    contentType->{ _id, name },
    seotitle,
    description
  }
`);

/* ---------- page content clusters (contentType dispatch) ---------- */

export const impactPageContentQuery = defineQuery(`
  *[_id == "impactPageContent"][0]{
    _id,
    carbonOffsetTabs[]{
      _key,
      name,
      metrics[]{
        _key,
        value,
        label,
        icon{ ${imageFields} }
      }
    },
    environmentalCategories[]{
      _key,
      name,
      summary,
      icon{ ${imageFields} },
      stats[]{
        _key,
        value,
        label
      }
    }
  }
`);

export const teamQuery = defineQuery(`
  *[_type == "team"] | order(order asc){
    _id,
    "id": _id,
    name,
    "slug": slug.current,
    role,
    roleSubtitle,
    excerpt,
    bio,
    order,
    image{ ${imageFields} }
  }
`);

export const teamSlugsQuery = defineQuery(`
  *[_type == "team" && defined(slug.current)]{ "slug": slug.current }
`);

export const teamMemberBySlugQuery = defineQuery(`
  *[_type == "team" && slug.current == $slug][0]{
    _id,
    _type,
    "id": _id,
    name,
    "slug": slug.current,
    role,
    roleSubtitle,
    excerpt,
    bio,
    order,
    image{ ${imageFields} }
  }
`);

// Returns hidden and inactive projects too. `isShown` and `isPlotted` in
// `lib/mapProjects/display.ts` decide what the map and the ticker show.
export const casestudiesQuery = defineQuery(`
  *[_type == "casestudies"]{
    _id,
    "id": _id,
    title,
    plantId,
    plantName,
    projectName,
    projectId,
    projectType,
    projectStatus,
    active,
    hiddenAt,
    entity,
    financing,
    size,
    technologies,
    sizeMw,
    financingAmount,
    content,
    address,
    city,
    state,
    location,
    image{ ${imageFields} }
  }
`);

export const projectMapQuery = defineQuery(`
  *[_type == "projectMap" && _id == "projectMap"][0]{
    restingPrompt,
    categoryDescriptions{ energyEfficiency, solar, solarBess, bess }
  }
`);

/* ---------- event ---------- */

export const allEventSlugsQuery = defineQuery(`
  *[_type == "event" && defined(slug.current)]{ "slug": slug.current }
`);

export const allEventsQuery = defineQuery(`
  *[_type == "event"] | order(eventAt desc){
    _id,
    name,
    "slug": slug.current,
    eventAt,
    description,
    publication,
    image{ ${imageFields} }
  }
`);

export const eventBySlugQuery = defineQuery(`
  *[_type == "event" && slug.current == $slug][0]{
    _id,
    _type,
    name,
    "slug": slug.current,
    eventAt,
    publication,
    description,
    content,
    image{ ${imageFields} }
  }
`);

/* ---------- news ---------- */

// News and case studies share one body field, so they share its projection.
const articleBodyFields = /* groq */ `
  body[]{
    ...,
    _type == "imageWithCaption" => {
      ...,
      image{ ..., asset->{ url, altText } }
    },
    markDefs[]{
      ...,
      _type == "internalLink" => {
        ...,
        reference->{ _type, slug }
      }
    }
  }
`;

export const allNewsSlugsQuery = defineQuery(`
  *[_type == "news" && defined(slug.current)]{ "slug": slug.current }
`);

export const allNewsQuery = defineQuery(`
  *[_type == "news"] | order(publishedAt desc){
    _id,
    title,
    "slug": slug.current,
    subhead,
    publication,
    publishedAt,
    excerpt,
    heroImage{ ${imageFields} },
    featuredImage{ ${imageFields} }
  }
`);

export const newsBySlugQuery = defineQuery(`
  *[_type == "news" && slug.current == $slug][0]{
    _id,
    _type,
    title,
    "slug": slug.current,
    subhead,
    publication,
    publishedAt,
    excerpt,
    heroImage{ ${imageFields} },
    featuredImage{ ${imageFields} },
    ${articleBodyFields},
    seoDescription
  }
`);

/* ---------- case study ---------- */

// The project's fields come through the reference, so a case study copies no project data.
const caseStudyProjectNames = /* groq */ `
  plantName, projectName, title, projectType, technologies, city, state
`;
const caseStudyProjectFields = /* groq */ `
  project->{ ${caseStudyProjectNames} }
`;

/** The detail page also draws the project's state and its default stats (D-62). */
const caseStudyDetailProjectFields = /* groq */ `
  project->{
    ${caseStudyProjectNames},
    location, sizeMw, financingAmount, size
  }
`;

export const allCaseStudiesQuery = defineQuery(`
  *[_type == "caseStudy" && defined(slug.current)] | order(publishedAt desc){
    _id,
    title,
    "slug": slug.current,
    subhead,
    publishedAt,
    excerpt,
    heroImage{ ${imageFields} },
    featuredImage{ ${imageFields} },
    ${caseStudyProjectFields}
  }
`);

export const allCaseStudySlugsQuery = defineQuery(`
  *[_type == "caseStudy" && defined(slug.current)]{ "slug": slug.current }
`);

export const caseStudyBySlugQuery = defineQuery(`
  *[_type == "caseStudy" && slug.current == $slug][0]{
    _id,
    _type,
    title,
    "slug": slug.current,
    subhead,
    publishedAt,
    excerpt,
    heroImage{ ${imageFields} },
    headerStyle,
    stats[]{ _key, label, value },
    // The editor's text alternative replaces the asset's, which the image fields set first.
    mapImage{ ${imageFields}, "alt": alt },
    partner{ name, logo{ ${imageFields} } },
    ${articleBodyFields},
    seoDescription,
    ${caseStudyDetailProjectFields}
  }
`);
