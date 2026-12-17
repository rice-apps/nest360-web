import config from "@payload-config";
import { getPayload, type Where } from "payload";

import type { Resource } from "@/app/(frontend)/resources/types";
import { searchIds } from "@/lib/data/search";
import { getCollections } from "@/lib/data/projects";
import { LANGUAGES } from "@/lib/languages";
import { applyFilters, type FilterOption, type Filters, type Listed } from "@/lib/resourceFilters";
import { resourceIcon } from "@/lib/resourceIcons";
import type { ContentType, Document, Media, Resource as ResourceEntry, Tag } from "@/payload-types";

// Relationships are IDs until populated; depth 2 populates tags, the file, and the file's preview image
function populated<T extends object>(value: number | T | null | undefined): T | null {
  return value && typeof value === "object" ? value : null;
}

// Cards per gallery page: room for every hub card (27 today) on one page, and fills the 2- and 3-column grids
export const RESOURCES_PER_PAGE = 30;

// The filters from the URL (query is the search words; empty means no search), and the page wanted
export type ResourcePageOptions = Filters & { page: number };

// Matches no document (every document has an id), for a search that matched nothing
const NOTHING: Where = { id: { exists: false } };

// The fields each card needs, loaded only for the resources on the page being shown
const CARD_SELECT = {
  title: true,
  summary: true,
  resourceType: true,
  document: true,
  videoUrl: true,
  externalUrl: true,
  thumbnail: true,
  contentType: true,
  audience: true,
  language: true,
  tags: true,
  authors: true,
  journalOrPublisher: true,
  publicationDate: true,
} as const;

// One page of the /resources gallery, plus what the sidebar needs. Like the hub on nest360.org, the gallery lists
// the project pages ("collections", e.g. Clinical Modules), not every file on them: a resource is listed on
// its own only when no published page has it (e.g. an off-site video), so nothing is out of reach.
// - A search finds a page by its own words (title, description, group titles) or by any resource on it; the
//   card then names the resources that matched (matchedTitles). A resource on no page is found by its own.
// - The database finds the published resources matching the search (and leaves out drafts twice: by the
//   explicit _status filter, and by overrideAccess: false, which applies the public read rule), returning
//   only what filtering and sorting need: title, date, tag ids, content type, audience and language.
// - The filters, sort and page then apply to pages and resources at once (applyFilters,
//   lib/resourceFilters.ts), so totalDocs, the filter options and every page describe the same list. Only the
//   resources on the page shown are then loaded in full for their cards.
// - Without search words, publications are left out (they have their own gallery at /publications).
// - options: the content types, languages and tags of everything matching the search, before the filters, so
//   ticking one doesn't hide the others. Content types come in the order staff set in the admin.
export async function getResourcePage({ page, ...filters }: ResourcePageOptions) {
  const { query } = filters;
  const payload = await getPayload({ config });

  const [matchedResources, matchedPages] = query
    ? await Promise.all([searchIds(query, "resources"), searchIds(query, "projects")])
    : [null, null];
  const matching: Where[] = [{ _status: { equals: "published" } }];
  if (matchedResources) {
    matching.push(matchedResources.length ? { id: { in: matchedResources } } : NOTHING);
  } else {
    matching.push({ resourceType: { not_equals: "publication" } });
  }

  // All at once rather than one after another: each is a round trip to the database. Every tag's name and
  // content type is loaded (there are only a few dozen) so this doesn't wait for the resources to know which.
  const [rows, collections, allTags, allTypes] = await Promise.all([
    payload.find({
      collection: "resources",
      where: { and: matching },
      pagination: false,
      depth: 0,
      overrideAccess: false,
      select: { title: true, createdAt: true, tags: true, contentType: true, audience: true, language: true },
    }),
    getCollections(),
    payload.find({ collection: "tags", pagination: false, depth: 0, select: { name: true } }),
    payload.find({
      collection: "content-types", pagination: false, depth: 0, sort: "_order", select: { title: true, slug: true },
    }),
  ]);

  // Tag ids to names, for filtering by the names in the URL and for the sidebar
  // Keyed so an empty relationship (null) simply finds nothing
  const tagName = new Map<number | null | undefined, string>(allTags.docs.map((tag) => [tag.id, tag.name]));
  const typeSlug = new Map<number | null | undefined, string>(allTypes.docs.map((type) => [type.id, type.slug]));

  // The pages to list: all of them, or with a search, those matching by their own words or by a resource on them
  const found = new Set(matchedResources ?? []);
  const pages: Listed[] = collections.flatMap(({ id, listed, resources }) => {
    if (!query) return [listed];
    const matchedTitles = resources.filter((resource) => found.has(resource.id)).map((resource) => resource.title);
    if (!matchedPages?.includes(id) && !matchedTitles.length) return [];
    return [{ ...listed, resource: { ...listed.resource, matchedTitles } }];
  });
  const onPages = new Set(collections.flatMap(({ resources }) => resources.map((resource) => resource.id)));

  // Each resource on no page as a stand-in card (title, date, tags), replaced by its full card if it's shown
  const listed: Listed[] = [
    ...rows.docs.filter((doc) => !onPages.has(doc.id)).map((doc) => ({
      resource: {
        id: `resource-${doc.id}`,
        category: "library" as const,
        title: doc.title,
        description: "",
        tags: (doc.tags ?? [])
          .map((tag) => tagName.get(idOf(tag)))
          .filter((name): name is string => Boolean(name)),
        audiences: doc.audience ?? [],
        contentTypes: [typeSlug.get(idOf(doc.contentType))].filter((slug): slug is string => Boolean(slug)),
        languages: [doc.language],
      },
      date: doc.createdAt,
    })),
    ...pages,
  ];

  // The search has already been applied, by the database
  const ordered = applyFilters(listed, { ...filters, query: "" });
  const shown = ordered.slice((page - 1) * RESOURCES_PER_PAGE, page * RESOURCES_PER_PAGE);

  const ids = shown.filter((card) => card.id.startsWith("resource-")).map((card) => Number(card.id.slice("resource-".length)));
  const full = ids.length
    ? await payload.find({
        collection: "resources",
        where: { id: { in: ids } },
        pagination: false,
        depth: 2,
        overrideAccess: false,
        select: CARD_SELECT,
        populate: {
          // Payload builds url from filename, so both are needed
          documents: { filename: true, url: true, mimeType: true, preview: true },
          media: { filename: true, url: true, alt: true, sizes: true },
          tags: { name: true },
          "content-types": { title: true, slug: true, icon: true },
        },
      })
    : { docs: [] };
  const fullCard = new Map(full.docs.map((doc) => [`resource-${doc.id}`, resourceToCard(doc)]));

  return {
    // A resource unpublished between the two queries is left out
    cards: shown.flatMap((card) => (card.id.startsWith("resource-") ? (fullCard.get(card.id) ?? []) : [card])),
    totalDocs: ordered.length,
    totalPages: Math.ceil(ordered.length / RESOURCES_PER_PAGE),
    page,
    options: filterOptions(listed, filters, allTypes.docs),
  };
}

// What the sidebar offers: the values found among the matches, plus any ticked (so a ticked filter can
// always be unticked, even when the search no longer matches it). Languages only when there's a choice.
function filterOptions(listed: Listed[], ticked: Filters, types: Pick<ContentType, "title" | "slug">[]) {
  const found = (key: "contentTypes" | "languages" | "tags", alsoTicked: string[]) =>
    new Set([...listed.flatMap(({ resource }) => resource[key] ?? []), ...alsoTicked]);

  const typesFound = found("contentTypes", ticked.types);
  const contentTypes: FilterOption[] = types
    .filter((type) => typesFound.has(type.slug))
    .map((type) => ({ value: type.slug, label: type.title }));

  const languagesFound = found("languages", ticked.languages);
  const languages: FilterOption[] = Object.entries(LANGUAGES)
    .filter(([code]) => languagesFound.has(code))
    .map(([value, label]) => ({ value, label }));

  const tags = [...found("tags", ticked.tags)].sort((a, b) => a.localeCompare(b));

  return { contentTypes, languages: languages.length > 1 ? languages : [], tags };
}

// A relationship is an id, or the document when populated
function idOf(value: number | { id: number } | null | undefined) {
  return value && typeof value === "object" ? value.id : value;
}

// The fields of a resource that its card uses
type CardFields = Pick<
  ResourceEntry,
  | "id"
  | "title"
  | "summary"
  | "resourceType"
  | "document"
  | "videoUrl"
  | "externalUrl"
  | "thumbnail"
  | "contentType"
  | "audience"
  | "language"
  | "tags"
  | "authors"
  | "journalOrPublisher"
  | "publicationDate"
>;

// Turns a resource from the admin into the card fields in resources/types.ts:
// - linkUrl: the video or external link; for a publication its paper page (Springer, Google Scholar, ...);
//   otherwise the uploaded file. Publications open in a new tab, as on /publications.
// - image: the thumbnail, or else the PDF's first-page preview; without either, iconName and iconLabel give
//   the default picture (lib/resourceIcons.ts)
// - category: its audience, for the card's label, when it has exactly one; otherwise 'library' (no label)
// - languageLabel: the language, when it isn't English
export function resourceToCard(resource: CardFields): Resource {
  const file = populated<Document>(resource.document);
  const picture = populated<Media>(resource.thumbnail) ?? populated<Media>(file?.preview);

  const linkUrl =
    resource.resourceType === "video"
      ? resource.videoUrl
      : resource.resourceType === "link" || resource.resourceType === "publication"
        ? (resource.externalUrl ?? file?.url)
        : (file?.url ?? resource.externalUrl);

  const tags = (resource.tags ?? [])
    .map((tag) => populated<Tag>(tag)?.name)
    .filter((name): name is string => Boolean(name));

  const audiences = resource.audience ?? [];
  const contentType = populated<ContentType>(resource.contentType);
  const icon = resourceIcon({ resourceType: resource.resourceType, contentType, mimeType: file?.mimeType });

  return {
    id: `resource-${resource.id}`,
    category: audiences.length === 1 ? audiences[0] : "library",
    title: resource.title,
    description: resource.summary,
    badgeText: resource.resourceType === "video" ? "Video" : undefined,
    image: picture?.url
      ? { url: picture.sizes?.thumbnail?.url ?? picture.url, alt: picture.alt ?? undefined }
      : undefined,
    iconName: icon.name,
    iconLabel: icon.label,
    languageLabel: resource.language && resource.language !== "en" ? LANGUAGES[resource.language] : undefined,
    audiences,
    contentTypes: contentType ? [contentType.slug] : [],
    languages: resource.language ? [resource.language] : [],
    authorOrOrganization: resource.authors ?? resource.journalOrPublisher ?? undefined,
    linkUrl: linkUrl ?? undefined,
    // Links, videos and publications open on another site (YouTube, Vimeo, a journal), so in a new tab
    opensInNewTab: resource.resourceType !== "document" || undefined,
    tags: [...new Set(tags)],
  };
}

// Every published publication (Resources with type "Publication"), most recently updated first, for the
// /publications gallery. The same records also appear in /resources search results, so staff enter each
// paper once. depth 2 fills in the file, its PDF preview, the thumbnail and the tags.
// overrideAccess: false applies the public's read rules, so drafts and unpublished entries are left out.
export async function getPublications() {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: "resources",
    where: { resourceType: { equals: "publication" } },
    depth: 2,
    limit: 500,
    sort: "-updatedAt",
    overrideAccess: false,
    // Only what publicationToListed reads. Leaves out `projects` (the "used on" join).
    select: {
      title: true,
      slug: true,
      summary: true,
      resourceType: true,
      document: true,
      externalUrl: true,
      thumbnail: true,
      tags: true,
      authors: true,
      journalOrPublisher: true,
      doi: true,
      citation: true,
      updatedAt: true,
    },
    populate: {
      // Payload builds url from filename, so both are needed
      documents: { filename: true, url: true, preview: true },
      media: { filename: true, url: true, alt: true },
      tags: { name: true },
    },
  });
  return docs;
}

// One publication as getPublications returns it (only the selected fields)
export type Publication = Awaited<ReturnType<typeof getPublications>>[number];

// Turns a publication into a /publications card plus the date it sorts by:
// - image: its own thumbnail, else the picture made from its PDF's first page
// - linkUrl: the paper's page (Springer, Google Scholar, ...), else the uploaded file; opens in a new tab
// - publishedDate: when it was last saved in the admin, shown as "Posted: Month Year"
// - searchText: authors, journal, DOI and citation, so the search box finds them (tags are searched too)
export function publicationToListed(publication: Publication): Listed {
  const file = populated<Document>(publication.document);
  const picture = populated<Media>(publication.thumbnail) ?? populated<Media>(file?.preview);
  const date = publication.updatedAt;

  const resource: Resource = {
    id: `publication-${publication.id}`,
    category: "library",
    title: publication.title,
    description: publication.summary,
    image: picture?.url ? { url: picture.url, alt: picture.alt } : undefined,
    linkUrl: publication.externalUrl ?? file?.url ?? undefined,
    opensInNewTab: true,
    publishedDate: date,
    authorOrOrganization: publication.authors ?? undefined,
    searchText: [publication.authors, publication.journalOrPublisher, publication.doi, publication.citation]
      .filter(Boolean)
      .join(" "),
    tags: (publication.tags ?? [])
      .map((tag) => populated<Tag>(tag)?.name)
      .filter((name): name is string => Boolean(name)),
  };

  return { resource, date };
}
