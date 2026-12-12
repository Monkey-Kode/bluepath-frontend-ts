/**
 * Display rules for map projects. The map, the ticker, and case studies all read them, so a
 * project shows the same location and fields everywhere. The map shows no names (D-56).
 */
import { type CategoryKey, categoryLabel, categoryOf } from '@/lib/categories';
import { stateName } from '@/utils/extractState';

type Text = string | null | undefined;
type List = readonly (string | null)[] | null | undefined;

export interface MapProject {
  plantName?: Text;
  projectName?: Text;
  title?: Text;
  projectType?: Text;
  projectStatus?: Text;
  active?: boolean | null;
  hiddenAt?: Text;
  location?: { lat?: number | null; lng?: number | null } | null;
  city?: Text;
  state?: Text;
  entity?: List;
  financing?: List;
  /** Dollars, from the old website. */
  size?: number | null;
  technologies?: List;
  /** Megawatts DC, from BlueIQ's daily file. */
  sizeMw?: number | null;
  /** Dollars, from BlueIQ's daily file. */
  financingAmount?: number | null;
}

export interface PanelField {
  label: string;
  value: string;
}

/** The pairs that have a value, as fields. The map panel and the case study's stats skip blanks. */
export const filledFields = (
  pairs: readonly (readonly [string, string | null])[],
): PanelField[] =>
  pairs.flatMap(([label, value]) => (value ? [{ label, value }] : []));

/** What the map shows in place of a project's name (D-56). */
export interface ProjectLabel {
  /** The entity type, as the live site and the ticker lead with it, else the category. */
  lead: string;
  /** The category's name. Null when the lead already gives it. */
  category: string | null;
  /** The city and state, such as "Phoenix, Arizona", or null. */
  place: string | null;
}

export interface ProjectPanel {
  /** The label's lead. */
  lead: string;
  category: CategoryKey | null;
  /** In panel order, with blank fields dropped. */
  fields: PanelField[];
}

/** Trims a value and collapses its inner spaces. A missing value becomes blank. */
export const clean = (value: Text) => value?.trim().replace(/\s+/g, ' ') ?? '';

/** A cleaned value in lower case, for matching without regard to case or spacing. */
export const normalized = (value: Text) => clean(value).toLowerCase();

/** Trims each value and drops blanks and repeats. */
export const distinct = (values: List) => [
  ...new Set((values ?? []).map(clean).filter(Boolean)),
];

/**
 * A blank Active counts as Yes. A project hides once it leaves BlueIQ's latest file (AC-4.5).
 * The ticker lists every shown project.
 */
export function isShown(project: MapProject) {
  return project.active !== false && !project.hiddenAt;
}

/** Whether the project has a finite latitude and longitude. */
export function hasCoordinates<T extends Pick<MapProject, 'location'>>(
  project: T,
): project is T & { location: google.maps.LatLngLiteral } {
  const { location } = project;
  return Number.isFinite(location?.lat) && Number.isFinite(location?.lng);
}

/** A marker needs a shown project with a latitude, a longitude, and a category (AC-2.1). */
export function isPlotted<T extends MapProject>(
  project: T,
): project is T & { location: google.maps.LatLngLiteral } {
  return (
    isShown(project) && hasCoordinates(project) && categoryOf(project) !== null
  );
}

/**
 * Plant Name, else Project Name, else the website's old title. The Studio, case studies, and map
 * search read it. The map never shows it (D-56).
 */
export function displayName(
  project: Pick<MapProject, 'plantName' | 'projectName' | 'title'>,
) {
  return (
    [project.plantName, project.projectName, project.title]
      .map(clean)
      .find(Boolean) ?? ''
  );
}

/** The city and the state's full name, such as "Newton, Massachusetts". */
export function locationOf(project: Pick<MapProject, 'city' | 'state'>) {
  return (
    [clean(project.city), stateName(project.state)]
      .filter(Boolean)
      .join(', ') || null
  );
}

const megawatts = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });

/** Whole dollars without cents, and any other amount with them. */
const dollars = (amount: number) =>
  amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  });

const numberOf = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** BlueIQ's size in megawatts DC, such as "1.5092 MWdc". */
export function sizeOf(project: Pick<MapProject, 'sizeMw'>) {
  const sizeMw = numberOf(project.sizeMw);
  return sizeMw === null ? null : `${megawatts.format(sizeMw)} MWdc`;
}

/**
 * The panel, the markers, and the search rows lead with this in place of a name (D-56). BlueIQ's
 * file has no Entity Type, so many plants lead with their category.
 */
export function labelOf(project: MapProject): ProjectLabel {
  const category = categoryLabel(project);
  const entity = distinct(project.entity).join(', ');
  return {
    lead: entity || category || '',
    category: entity ? category : null,
    place: locationOf(project),
  };
}

/**
 * BlueIQ's Financing Amount, else the website's Size ($), in dollars (D-59). BlueIQ hasn't sent
 * amounts yet, so most projects show their Size ($). Null when the project has neither.
 */
export function financingOf(
  project: Pick<MapProject, 'financingAmount' | 'size'>,
) {
  const amount = numberOf(project.financingAmount) ?? numberOf(project.size);
  return amount === null ? null : dollars(amount);
}

/**
 * What the panel shows for a picked marker (AC-2.4). After the category and location, it shows
 * the Technology / Project Type, the financing, and the size, each only when filled (G2, G3).
 */
export function panelOf(project: MapProject): ProjectPanel {
  const { lead, category, place } = labelOf(project);
  return {
    lead,
    category: categoryOf(project),
    fields: filledFields([
      ['Category', category],
      ['Location', place],
      ['Technology / Project Type', clean(project.projectType)],
      ['Financing', financingOf(project)],
      ['Size', sizeOf(project)],
    ]),
  };
}
