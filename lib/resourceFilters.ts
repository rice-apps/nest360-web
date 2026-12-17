import type { Resource } from '@/app/(frontend)/resources/types';
import type { Audience } from '@/fields/audience';

export const FILTER_FORM_ID = 'resource-filters';

export const SORTS = {
  newest: 'Most Recent',
  oldest: 'Oldest',
  az: 'Alphabetical (A–Z)',
} as const;

export type Sort = keyof typeof SORTS;

// Labels for the User Type filter, in this order. A resource marked for no audience is for everyone, so it
// matches whichever is ticked.
export const USER_TYPES: { value: Audience; label: string }[] = [
  { value: 'healthcare', label: 'Healthcare Professionals & BMETs' },
  { value: 'innovators', label: 'Innovators & Manufacturers' },
  { value: 'implementors', label: 'Implementers' },
  { value: 'families', label: 'Families' },
];

// One choice in a filter group: the value in the URL and the label shown
export interface FilterOption {
  value: string;
  label: string;
}

export interface Listed {
  resource: Resource;
  date?: string;
}

// What the URL asks for: ?q=&sort=&audience=healthcare&type=job-aids&language=pt&tag=Malawi
// (content types by slug, tags by name). Within a group any ticked value matches; every group must match.
export interface Filters {
  query: string;
  sort: Sort;
  audiences: string[];
  types: string[];
  languages: string[];
  tags: string[];
}

type SearchParams = Record<string, string | string[] | undefined>;

const list = (value: string | string[] | undefined): string[] =>
  value === undefined ? [] : [value].flat();

const lower = (text: string) => text.toLocaleLowerCase('en-US');

export function parseFilters(params: SearchParams): Filters {
  const sort = list(params.sort)[0];

  return {
    query: (list(params.q)[0] ?? '').trim(),
    sort: sort && sort in SORTS ? (sort as Sort) : 'newest',
    audiences: list(params.audience),
    types: list(params.type),
    languages: list(params.language),
    tags: list(params.tag),
  };
}

export const NO_FILTERS: Filters = {
  query: '',
  sort: 'newest',
  audiences: [],
  types: [],
  languages: [],
  tags: [],
};

export function filtersToQuery({ query, sort, audiences, types, languages, tags }: Filters) {
  const params = new URLSearchParams();

  if (query.trim()) params.set('q', query.trim());
  if (sort !== 'newest') params.set('sort', sort);

  audiences.forEach((value) => params.append('audience', value));
  types.forEach((value) => params.append('type', value));
  languages.forEach((value) => params.append('language', value));
  tags.forEach((value) => params.append('tag', value));

  const text = params.toString();
  return text ? `?${text}` : '';
}

function matchesQuery(resource: Resource, query: string) {
  const words = lower(query).split(/\s+/).filter(Boolean);

  if (!words.length) return true;

  const text = lower([
    resource.title,
    resource.description,
    resource.authorOrOrganization ?? '',
    resource.searchText ?? '',
    ...(resource.tags ?? []),
  ].join(' '));

  return words.every((word) => text.includes(word));
}

function hasAnyTag(resource: Resource, wanted: string[]) {
  if (!wanted.length) return true;

  const names = wanted.map(lower);

  return Boolean(
    resource.tags?.some((tag) => names.includes(lower(tag))),
  );
}

// Any of the wanted values, or no wanted values at all
const anyOf = (values: string[] | undefined, wanted: string[]) =>
  !wanted.length || Boolean(values?.some((value) => wanted.includes(value)));

export function applyFilters(
  items: Listed[],
  { query, sort, audiences, types, languages, tags }: Filters,
): Resource[] {
  const kept = items.filter(
    ({ resource }) =>
      matchesQuery(resource, query) &&
      // No audience means it's for everyone
      (!resource.audiences?.length || anyOf(resource.audiences, audiences)) &&
      anyOf(resource.contentTypes, types) &&
      anyOf(resource.languages, languages) &&
      hasAnyTag(resource, tags),
  );

  const byTitle = (a: Listed, b: Listed) =>
    a.resource.title.localeCompare(b.resource.title);

  const byDate = (a: Listed, b: Listed) => {
    if (!a.date || !b.date) {
      return Number(!a.date) - Number(!b.date);
    }

    return sort === 'newest'
      ? b.date.localeCompare(a.date)
      : a.date.localeCompare(b.date);
  };

  return kept
    .sort(sort === 'az' ? byTitle : byDate)
    .map(({ resource }) => resource);
}