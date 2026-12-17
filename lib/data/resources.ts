import config from "@payload-config";
import { getPayload, type Where } from "payload";

import type { Resource } from "@/app/(frontend)/resources/types";
import { searchIds } from "@/lib/data/search";
import { getCollections } from "@/lib/data/projects";
import { applyFilters, type Listed, type Sort } from "@/lib/resourceFilters";
import type { Document, Media, Resource as ResourceEntry, Tag } from "@/payload-types";

// Relationships are IDs until populated; depth 2 populates tags, the file, and the file's preview image
function populated<T extends object>(value: number | T | null | undefined): T | null {
  return value && typeof value === "object" ? value : null;
}

export const RESOURCES_PER_PAGE = 24;

export type ResourcePageOptions = {
  // Search words; empty means no search
  query: string;
  // Tag names ticked under Content Type and under Topic / Focus. An item needs at least one of each
  // group that has any ticked.
  tags: string[];
  topics: string[];
  sort: Sort;
  page: number;
};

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
  tags: true,
  authors: true,
  journalOrPublisher: true,
  publicationDate: true,
} as const;

// One page of the /resources gallery, plus what the sidebar needs. The gallery is one list: individual
// resources (files, videos, links) and curated project pages ("collections", e.g. Clinical Modules) together,
// as on nest360.org.
// - The database finds every published resource matching the search (and leaves out drafts twice: by the
//   explicit _status filter, and by overrideAccess: false, which applies the public read rule), returning
//   only what filtering and sorting need: title, date and tag ids.
// - Collections matching the search join them, and the tag filters, sort and page then apply to both at once
//   (applyFilters, lib/resourceFilters.ts), so totalDocs, the filter options and every page describe the same
//   list. Only the resources on the page shown are then loaded in full for their cards.
// - Without search words, publications are left out (they have their own gallery at /publications).
// - tagNames: the tags of everything matching the search, before the tag filters, so ticking one doesn't
//   hide the others.
export async function getResourcePage({ query, tags, topics, sort, page }: ResourcePageOptions) {
  const payload = await getPayload({ config });

  const matching: Where[] = [{ _status: { equals: "published" } }];
  if (query) {
    const ids = await searchIds(query, "resources");
    matching.push(ids.length ? { id: { in: ids } } : NOTHING);
  } else {
    matching.push({ resourceType: { not_equals: "publication" } });
  }

  // All at once rather than one after another: each is a round trip to the database. Every tag's name is
  // loaded (there are only a few dozen) so this doesn't have to wait for the resources to know which.
  const [rows, collections, allTags] = await Promise.all([
    payload.find({
      collection: "resources",
      where: { and: matching },
      pagination: false,
      depth: 0,
      overrideAccess: false,
      select: { title: true, createdAt: true, tags: true },
    }),
    getCollections(query),
    payload.find({ collection: "tags", pagination: false, depth: 0, select: { name: true } }),
  ]);

  // Tag ids to names, for filtering by the names in the URL and for the sidebar
  const tagName = new Map(allTags.docs.map((tag) => [tag.id, tag.name] as const));

  // Each resource as a stand-in card (title, date, tags), replaced by its full card if it's on this page
  const listed: Listed[] = [
    ...rows.docs.map((doc) => ({
      resource: {
        id: `resource-${doc.id}`,
        category: "library" as const,
        title: doc.title,
        description: "",
        tags: (doc.tags ?? [])
          .map((tag) => tagName.get(typeof tag === "object" ? tag.id : tag))
          .filter((name): name is string => Boolean(name)),
      },
      date: doc.createdAt,
    })),
    ...collections,
  ];

  const ordered = applyFilters(listed, { query: "", sort, audiences: [], tags, topics });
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
          documents: { filename: true, url: true, preview: true },
          media: { filename: true, url: true, alt: true, sizes: true },
          tags: { name: true },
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
    tagNames: [...new Set(listed.flatMap(({ resource }) => resource.tags ?? []))],
  };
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
  | "tags"
  | "authors"
  | "journalOrPublisher"
  | "publicationDate"
>;

// Turns a resource from the admin into the card fields in resources/types.ts:
// - linkUrl: the video or external link; for a publication its paper page (Springer, Google Scholar, ...);
//   otherwise the uploaded file. Publications open in a new tab, as on /publications.
// - downloadUrl: the uploaded file, when there is one
// - image: the thumbnail, or else the PDF's first-page preview
// - category: 'library', since individual resources have no audience field (projects do)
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

  return {
    id: `resource-${resource.id}`,
    category: "library",
    title: resource.title,
    description: resource.summary,
    badgeText: resource.resourceType === "video" ? "Video" : undefined,
    image: picture?.url
      ? { url: picture.sizes?.thumbnail?.url ?? picture.url, alt: picture.alt ?? undefined }
      : undefined,
    publishedDate: resource.publicationDate ?? undefined,
    authorOrOrganization: resource.authors ?? resource.journalOrPublisher ?? undefined,
    linkUrl: linkUrl ?? undefined,
    opensInNewTab: resource.resourceType === "publication" || undefined,
    downloadUrl: file?.url ?? undefined,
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
// - searchText: authors, journal, DOI and citation, so the search box finds them (tags/topics are searched too)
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
