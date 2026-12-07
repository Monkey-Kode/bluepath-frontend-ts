/**
 * Map search (FR-016, AC-9.2, AC-9.4, AC-9.5). It filters the projects that the page already
 * loads, so a search sends no request to Sanity (AC-9.9). Only plotted projects match, because a
 * pick zooms to a marker.
 */
import { type CategoryKey, categoryOf } from '@/lib/categories';
import { stateName } from '@/utils/extractState';
import {
  clean,
  displayName,
  financingOf,
  isPlotted,
  labelOf,
  type MapProject,
  type ProjectLabel,
} from './display';
import { MAP_STATES, type StateOutlines, stateAt } from './outlines';

/** Plain and State search start at two characters (D-43). */
export const MIN_QUERY_LENGTH = 2;

/** Plain and ZIP Code search list at most this many projects (AC-9.2, AC-9.5). */
export const MAX_RESULTS = 10;

export interface SearchProject extends MapProject {
  id: string;
  address?: string | null;
}

export interface ProjectResult {
  id: string;
  /** Picks the row's swatch. */
  category: CategoryKey;
  /** What the row shows. It never holds a name (D-56). */
  label: ProjectLabel;
  /** The panel's Financing, which tells apart rows that share a label (D-59). */
  financing: string | null;
  /** The distance from a searched ZIP. Only ZIP Code search sets it. */
  miles?: number;
}

export interface StateResult {
  code: string;
  name: string;
  /** The state's plotted projects. A state without any still matches, so the list can say so. */
  count: number;
}

/** Gives the full name of the state that a plotted project belongs to, or null. */
export type StateOf = (
  project: SearchProject,
  location: google.maps.LatLngLiteral,
) => string | null;

/**
 * State search places a project by its pin, as the shading does (AC-2.2). So a picked state's
 * count and list match the map. A pin outside every outline, or a failed outlines load, falls back
 * to the State field.
 */
export function stateByOutlines(outlines: StateOutlines | null): StateOf {
  return (project, location) =>
    (outlines && stateAt(outlines, location)) || stateName(project.state);
}

const byField = stateByOutlines(null);

const normalize = (text: string | null | undefined) =>
  clean(text).toLowerCase();

interface Plotted {
  project: SearchProject;
  category: CategoryKey;
  location: google.maps.LatLngLiteral;
}

function plotted(projects: readonly SearchProject[]): Plotted[] {
  return projects.flatMap((project) => {
    if (!isPlotted(project)) return [];
    const category = categoryOf(project);
    return category ? [{ project, category, location: project.location }] : [];
  });
}

const resultOf = ({ project, category }: Plotted): ProjectResult => ({
  id: project.id,
  category,
  label: labelOf(project),
  financing: financingOf(project),
});

/** A result with the name it hides, which only breaks ties. */
interface Row {
  result: ProjectResult;
  name: string;
}

const rowOf = (entry: Plotted): Row => ({
  result: resultOf(entry),
  name: displayName(entry.project),
});

/** Rows sort by what they show, then by name, so the order never shifts between visits. */
const byRow = ({ result: a, name: x }: Row, { result: b, name: y }: Row) =>
  a.label.lead.localeCompare(b.label.lead) ||
  (a.label.place ?? '').localeCompare(b.label.place ?? '') ||
  x.localeCompare(y);

/** The names and entity types, which a plain search ranks by. */
const ranked = (project: SearchProject) => [
  project.plantName,
  project.projectName,
  project.title,
  ...(project.entity ?? []),
];

/** The text a plain search looks in. Each field stays apart, so a match never spans two. */
function searchText(project: SearchProject) {
  return [
    ...ranked(project),
    project.address,
    project.city,
    stateName(project.state),
  ]
    .map(normalize)
    .join('\n');
}

/**
 * A name or entity type that starts with the text comes first, then one with a word that does.
 * A match in the place comes last.
 */
function rank(project: SearchProject, query: string) {
  return Math.min(
    ...ranked(project).map((text) => {
      const lower = normalize(text);
      if (lower.startsWith(query)) return 0;
      return lower.split(' ').some((word) => word.startsWith(query)) ? 1 : 2;
    }),
  );
}

/** Plotted projects whose name, entity type, or place holds the text (AC-9.2, D-56). */
export function matchProjects(
  projects: readonly SearchProject[],
  text: string,
): ProjectResult[] {
  const query = normalize(text);
  if (query.length < MIN_QUERY_LENGTH) return [];
  return plotted(projects)
    .filter(({ project }) => searchText(project).includes(query))
    .map((entry) => ({ ...rowOf(entry), rank: rank(entry.project, query) }))
    .sort((a, b) => a.rank - b.rank || byRow(a, b))
    .slice(0, MAX_RESULTS)
    .map(({ result }) => result);
}

/**
 * States whose code is the text, or whose name starts with it (AC-9.4). From three characters, a
 * word inside the name counts too, so "carolina" finds both Carolinas. Two letters stay a code,
 * so "ca" finds only California.
 */
export function matchStates(
  projects: readonly SearchProject[],
  text: string,
  stateOf: StateOf = byField,
): StateResult[] {
  const query = normalize(text);
  if (query.length < MIN_QUERY_LENGTH) return [];
  const counts = new Map<string, number>();
  for (const { project, location } of plotted(projects)) {
    const name = stateOf(project, location);
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return MAP_STATES.filter(([code, name]) => {
    const lower = name.toLowerCase();
    return (
      code.toLowerCase() === query ||
      lower.startsWith(query) ||
      (query.length > 2 &&
        lower.split(' ').some((word) => word.startsWith(query)))
    );
  })
    .map(([code, name]) => ({ code, name, count: counts.get(name) ?? 0 }))
    .sort(
      (a, b) =>
        Number(b.code.toLowerCase() === query) -
          Number(a.code.toLowerCase() === query) ||
        a.name.localeCompare(b.name),
    );
}

/** Every plotted project in a state, in row order. A state's list can pass 10, so it scrolls. */
export function projectsInState(
  projects: readonly SearchProject[],
  name: string,
  stateOf: StateOf = byField,
): ProjectResult[] {
  return plotted(projects)
    .filter(({ project, location }) => stateOf(project, location) === name)
    .map(rowOf)
    .sort(byRow)
    .map(({ result }) => result);
}

/** ZIP Code search waits for exactly five digits (AC-9.5). */
export const isZip = (text: string) => /^\d{5}$/.test(text.trim());

const EARTH_RADIUS_MILES = 3958.8;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** The great-circle distance in miles. */
function milesBetween(
  a: google.maps.LatLngLiteral,
  b: google.maps.LatLngLiteral,
) {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) *
      Math.cos(radians(b.lat)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h));
}

/** The plotted projects nearest a point, closest first, with their miles (AC-9.5). */
export function nearestProjects(
  projects: readonly SearchProject[],
  point: google.maps.LatLngLiteral,
): ProjectResult[] {
  return plotted(projects)
    .map((entry) => ({
      ...resultOf(entry),
      miles: milesBetween(point, entry.location),
    }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, MAX_RESULTS);
}
