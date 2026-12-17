import config from "@payload-config";
import { convertLexicalToPlaintext } from "@payloadcms/richtext-lexical/plaintext";
import { getPayload } from "payload";
import { cache } from "react";

import type { Resource } from "@/app/(frontend)/resources/types";
import { searchIds } from "@/lib/data/search";
import type { Listed } from "@/lib/resourceFilters";
import type { Document, Media, Project, Resource as ResourceEntry, Tag } from "@/payload-types";
import { canPreviewDrafts } from "@/lib/draftAccess";

// depth 3 fills in each group's resources, their files and tags, and each file's preview image,
// plus the featured images of related projects.
// overrideAccess: false applies the public's read rules, so unpublished resources stay as bare IDs
// (which the page skips).
// cache: the page and its metadata both ask for the same project, so look it up once per request
export const getProjectBySlug = cache(async (slug: string): Promise<Project | null> => {
  const payload = await getPayload({ config });
  // In preview (staff only, checked by canPreviewDrafts): the latest draft, and linked resources whether
  // published or not. Otherwise the published version and only published resources.
  const draft = await canPreviewDrafts(payload);
  const { docs } = await payload.find({
    collection: "projects",
    where: { slug: { equals: slug } },
    depth: 3,
    limit: 1,
    draft,
    overrideAccess: draft,
    // Only the fields the page reads from each linked document. Without this, related projects come
    // with all their groups and resources, and every resource with its "used on" list of projects.
    populate: {
      // What projectToResource needs for each related project's card. Not its resourceGroups, so a card
      // without a featured image shows no picture rather than loading every related resource.
      projects: {
        title: true,
        slug: true,
        category: true,
        tag: true,
        featuredImage: true,
        description: true,
        updatedAt: true,
      },
      resources: {
        title: true,
        resourceType: true,
        document: true,
        videoUrl: true,
        externalUrl: true,
        thumbnail: true,
        language: true,
        tags: true,
      },
      // Payload builds url from filename, so both are needed
      documents: { filename: true, url: true, mimeType: true, preview: true },
      media: {
        filename: true,
        url: true,
        alt: true,
        width: true,
        height: true,
        sizes: { thumbnail: { filename: true, url: true } },
      },
      tags: { name: true },
    },
  });
  return docs[0] ?? null;
});

// The curated project pages ("collections", e.g. Clinical Modules) for the /resources gallery, where they're
// listed with the individual resources (see getResourcePage in lib/data/resources.ts). Projects are few, so
// every match is loaded, as a card plus the date it sorts by. With a query, only projects whose title,
// description, group titles or citation match (through the search index).
// depth 3 fills in each group's resources, their tags and thumbnails, and each file's preview, which the
// cards need. overrideAccess: false applies the public's read rules, so unpublished resources don't count
// toward a card.
export async function getCollections(query: string): Promise<Listed[]> {
  const payload = await getPayload({ config });
  const ids = query ? await searchIds(query, "projects") : null;
  if (ids && !ids.length) return [];

  const { docs } = await payload.find({
    collection: "projects",
    where: ids ? { id: { in: ids } } : {},
    depth: 3,
    pagination: false,
    overrideAccess: false,
    // Only what projectToResource reads from each linked document, so the page doesn't load every related
    // project, and every resource's "used on" list, in full
    populate: {
      projects: { title: true },
      resources: { resourceType: true, document: true, thumbnail: true, tags: true, publicationDate: true },
      documents: { filename: true, url: true, preview: true },
      media: { filename: true, url: true, alt: true, sizes: { thumbnail: { filename: true, url: true } } },
      tags: { name: true },
    },
  });

  return docs.map((project) => ({ resource: projectToResource(project), date: project.createdAt }));
}

// Relationships are IDs until populated; the queries above use enough depth to populate them
function populated<T extends object>(value: number | T | null | undefined): T | null {
  return value && typeof value === "object" ? value : null;
}

// Every uploaded file a project or technology page lists, once each, in page order: what "Download all" puts in
// its zip. Only documents and publications have files; unpublished resources (bare IDs) are skipped like on the page.
export function projectFiles(page: {
  resourceGroups?: { resources?: { resource: number | ResourceEntry }[] | null }[] | null;
}): { url: string; filename: string }[] {
  const files = new Map<string, string>();
  for (const group of page.resourceGroups ?? []) {
    for (const entry of group.resources ?? []) {
      const resource = populated<ResourceEntry>(entry.resource);
      if (resource?.resourceType !== "document" && resource?.resourceType !== "publication") continue;
      const file = populated<Document>(resource.document);
      if (file?.url && file.filename && !files.has(file.url)) files.set(file.url, file.filename);
    }
  }
  return [...files].map(([url, filename]) => ({ url, filename }));
}

// Card text for a project: the first sentence of its description
export function firstSentence(description: Project["description"]) {
  const text = convertLexicalToPlaintext({ data: description }).trim();
  return text.match(/^.*?[.!?](\s|$)/)?.[0].trim() ?? text;
}

// Turns a project from the admin into the card fields in resources/types.ts, from the resources it lists:
// - image: the featured image, or else the first resource's thumbnail or PDF preview
// - badgeText: "New" when any resource is marked new, otherwise "Video" when one is a video
// - publishedDate: the most recent publication date among its resources, if any have one
// - tags: the page tag, then the resources' tags, without repeats
// - lastModified: when the project was last saved
export function projectToResource(project: Project): Resource {
  // Each group lists entries of { resource, isNew }. Unpublished resources stay as bare IDs and are skipped,
  // so their "new" flag doesn't count either.
  const entries = (project.resourceGroups ?? [])
    .flatMap((group) => group.resources ?? [])
    .map((entry) => ({ resource: populated<ResourceEntry>(entry.resource), isNew: Boolean(entry.isNew) }))
    .filter((entry): entry is { resource: ResourceEntry; isNew: boolean } => entry.resource !== null);
  const items = entries.map((entry) => entry.resource);

  const featured = populated<Media>(project.featuredImage);
  const fallback = items
    .map((item) => populated<Media>(item.thumbnail) ?? populated<Media>(populated<Document>(item.document)?.preview))
    .find((media) => media?.url);
  const image = featured?.url
    ? { url: featured.sizes?.thumbnail?.url ?? featured.url, alt: featured.alt }
    : fallback?.url
      ? { url: fallback.url, alt: fallback.alt }
      : undefined;

  const badgeText = entries.some((entry) => entry.isNew)
    ? "New"
    : items.some((item) => item.resourceType === "video")
      ? "Video"
      : undefined;

  const publishedDate = items
    .map((item) => item.publicationDate)
    .filter((date): date is string => Boolean(date))
    .sort()
    .at(-1);

  const tagNames = [project.tag, ...items.flatMap((item) => item.tags ?? [])]
    .map((tag) => populated<Tag>(tag)?.name)
    .filter((name): name is string => Boolean(name));

  return {
    // Prefixed so it can't clash with the ids of the hard-coded cards on /resources ("1", "2", ...)
    id: `project-${project.id}`,
    category: project.category,
    title: project.title,
    description: firstSentence(project.description),
    badgeText,
    image,
    publishedDate,
    lastModified: project.updatedAt,
    linkUrl: `/resources/${project.slug}`,
    linkIsPage: true,
    tags: [...new Set(tagNames)],
  };
}
