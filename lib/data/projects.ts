import config from "@payload-config";
import { convertLexicalToPlaintext } from "@payloadcms/richtext-lexical/plaintext";
import { getPayload } from "payload";
import { cache } from "react";

import type { Resource } from "@/app/(frontend)/resources/types";
import type { Listed } from "@/lib/resourceFilters";
import { resourceIcon } from "@/lib/resourceIcons";
import type { ContentType, Document, Media, Project, Resource as ResourceEntry, Tag } from "@/payload-types";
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
        contentType: true,
        tags: true,
      },
      // Each resource's type, for the icon of a file without a preview
      "content-types": { title: true, icon: true },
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

// A project page as the /resources gallery lists it: its card, plus the resources on it (so a search for a
// file can find the page, and resources on a page aren't listed again on their own)
export type Collection = {
  id: number;
  listed: Listed;
  resources: { id: number; title: string }[];
};

// Every published project page ("collection", e.g. Clinical Modules) for the /resources gallery (see
// getResourcePage in lib/data/resources.ts). Projects are few, so all are loaded, each as a card plus the date
// it sorts by. depth 3 fills in each group's resources, their tags and thumbnails, and each file's preview,
// which the cards need. overrideAccess: false applies the public's read rules, so unpublished resources don't
// count toward a card.
export async function getCollections(): Promise<Collection[]> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: "projects",
    depth: 3,
    pagination: false,
    overrideAccess: false,
    // Only what projectToResource reads from each linked document, so the page doesn't load every related
    // project, and every resource's "used on" list, in full
    populate: {
      projects: { title: true },
      resources: {
        title: true, resourceType: true, document: true, thumbnail: true, tags: true, contentType: true,
        language: true,
      },
      documents: { filename: true, url: true, preview: true },
      "content-types": { title: true, slug: true, icon: true },
      media: { filename: true, url: true, alt: true, sizes: { thumbnail: { filename: true, url: true } } },
      tags: { name: true },
    },
  });

  return docs.map((project) => ({
    id: project.id,
    listed: { resource: projectToResource(project), date: project.createdAt },
    // Unpublished resources stay bare IDs and don't count
    resources: (project.resourceGroups ?? [])
      .flatMap((group) => group.resources ?? [])
      .map((entry) => populated<ResourceEntry>(entry.resource))
      .filter((resource) => resource !== null)
      .map((resource) => ({ id: resource.id, title: resource.title })),
  }));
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
// - tags: the page tag, then the resources' tags, without repeats
// - contentTypes and languages: those of its resources, for the gallery's filters; its own audience
// - iconName: without an image, the icon of the content type most of its resources have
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

  const types = items.map((item) => populated<ContentType>(item.contentType)).filter((type) => type !== null);
  const count = new Map<string, number>();
  for (const type of types) count.set(type.slug, (count.get(type.slug) ?? 0) + 1);
  const commonest = types.find((type) => count.get(type.slug) === Math.max(...count.values()));
  const icon = commonest ? resourceIcon({ resourceType: "document", contentType: commonest }) : { name: "module" as const, label: "Collection" };

  const tagNames = [project.tag, ...items.flatMap((item) => item.tags ?? [])]
    .map((tag) => populated<Tag>(tag)?.name)
    .filter((name): name is string => Boolean(name));

  return {
    // Prefixed so it can't clash with a resource's id in the same list
    id: `project-${project.id}`,
    category: project.category,
    title: project.title,
    description: firstSentence(project.description),
    badgeText,
    image,
    iconName: icon.name,
    iconLabel: icon.label,
    linkUrl: `/resources/${project.slug}`,
    linkIsPage: true,
    tags: [...new Set(tagNames)],
    audiences: [project.category],
    contentTypes: [...count.keys()],
    languages: [...new Set(items.map((item) => item.language).filter(Boolean))],
  };
}
