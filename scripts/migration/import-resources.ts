import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { Payload } from 'payload'

import { AUDIENCE_OPTIONS, type Audience } from '../../fields/audience'
import type { Document, Project, Resource } from '../../payload-types'

// A hub card's picture, cached by prepare.py
export type ManifestImage = { file: string; sha256: string; mimetype: string; filename: string; alt: string }

// What scripts/migration/prepare.py writes to .migration/manifest.json
export type ManifestResource = {
  key: string // what the resource is, e.g. "file:<address>"; one resource per key however many pages list it
  title: string
  summary: string
  resourceType: 'document' | 'video' | 'link'
  contentType: string // a content type's slug, e.g. "job-aids"
  audience: Audience[]
  language: 'en' | 'pt'
  fileUrl?: string
  file?: string // the cached copy, e.g. downloads/<sha256>.pdf
  sha256?: string
  mimetype?: string
  filename?: string
  videoUrl?: string
  externalUrl?: string
  image?: ManifestImage // an off-site card's picture on the hub, saved as the resource's thumbnail
}
export type ManifestProject = {
  url: string
  slug: string
  title: string
  audience: Audience
  description: string[]
  layout: 'list' | 'groups'
  groups: { title: string; resources: { key: string; isNew: boolean }[] }[]
  image?: ManifestImage // the card's picture on the hub, saved as the page's featured image
}
export type Manifest = {
  version: number
  retrievedAt: string
  resources: ManifestResource[]
  projects: ManifestProject[]
  skipped: { page: string; url: string; reason: string }[]
}

const AUDIENCES = new Set<string>(AUDIENCE_OPTIONS.map((option) => option.value))
// How each kind of file starts, so a cached copy that isn't what it claims (e.g. an error page) is refused
const SIGNATURES: Record<string, string | null> = {
  'application/pdf': '%PDF-',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'PK\u0003\u0004',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'PK\u0003\u0004',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PK\u0003\u0004',
  'text/csv': null,
}
const IMAGE_SIGNATURES: Record<string, string> = {
  'image/jpeg': '\u00ff\u00d8\u00ff',
  'image/png': '\u0089PNG\r\n\u001a\n',
  'image/gif': 'GIF8',
  'image/webp': 'RIFF',
}
// The Documents "type" for each content type's files; anything else is "Other"
const DOCUMENT_TYPES: Record<string, Document['documentType']> = {
  'job-aids': 'clinical-aid',
  posters: 'clinical-aid',
  guidelines: 'clinical-aid',
  reports: 'report',
  dashboards: 'report',
  'surveys-forms': 'template',
}

const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
export const resourceSlug = (key: string) => `wp-${hash(key).slice(0, 24)}`

function richText(paragraphs: string[]): Project['description'] {
  return { root: {
    type: 'root', format: '', indent: 0, version: 1, direction: 'ltr',
    children: paragraphs.map((text) => ({
      type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', textFormat: 0,
      children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }],
    })),
  } }
}

// A cached file is the one prepare.py saved (same hash) and starts as its type should
async function checkCachedFile(directory: string, file: string, sha256: string | undefined, signature: string | null) {
  const data = await fs.readFile(path.join(directory, file))
  return hash(data) === sha256 && (!signature || data.subarray(0, signature.length).equals(Buffer.from(signature, 'latin1')))
}

async function validateImage(image: ManifestImage | undefined, directory: string, name: string) {
  if (!image) return
  if (!image.alt || !image.filename || !(image.mimetype in IMAGE_SIGNATURES) ||
      !/^downloads\/[a-f0-9]{64}\.(jpe?g|png|gif|webp)$/.test(image.file ?? '') ||
      !(await checkCachedFile(directory, image.file, image.sha256, IMAGE_SIGNATURES[image.mimetype]))) {
    throw new Error(`Damaged or incomplete picture: ${name}`)
  }
}

// Checks everything, cached files included, before the first database write: a bad download is not a resource
export async function validateManifest(manifest: Manifest, directory: string) {
  if (manifest.version !== 2 || !Array.isArray(manifest.resources) || !Array.isArray(manifest.projects)) {
    throw new Error('Expected a version-2 manifest from npm run migration:prepare.')
  }
  const keys = new Set<string>()
  for (const resource of manifest.resources) {
    const name = resource.title || resource.key
    if (!resource.key || keys.has(resource.key)) throw new Error(`Missing or repeated resource key: ${resource.key}`)
    keys.add(resource.key)
    if (!resource.title || !resource.summary || !resource.contentType || !['en', 'pt'].includes(resource.language) ||
        !resource.audience?.length || !resource.audience.every((value) => AUDIENCES.has(value))) {
      throw new Error(`Incomplete resource: ${name}`)
    }
    if (resource.resourceType === 'document') {
      if (!resource.mimetype || !(resource.mimetype in SIGNATURES) || !resource.filename ||
          !/^downloads\/[a-f0-9]{64}\.(pdf|docx|xlsx|pptx|csv)$/.test(resource.file ?? '') ||
          !/^https:\/\/(www\.)?nest360\.org\//.test(resource.fileUrl ?? '')) {
        throw new Error(`Incomplete file details: ${name}`)
      }
      if (!(await checkCachedFile(directory, resource.file!, resource.sha256, SIGNATURES[resource.mimetype]))) {
        throw new Error(`Cached file is damaged or not a ${resource.mimetype} file: ${resource.file}`)
      }
    } else if (resource.resourceType === 'video') {
      if (!/^https:\/\/\S+$/.test(resource.videoUrl ?? '')) throw new Error(`Missing video address: ${name}`)
    } else if (resource.resourceType === 'link') {
      if (!/^https?:\/\/\S+$/.test(resource.externalUrl ?? '')) throw new Error(`Missing link address: ${name}`)
    } else {
      throw new Error(`Unknown resource type: ${name}`)
    }
    await validateImage(resource.image, directory, name)
  }
  for (const project of manifest.projects) {
    if (!project.title || !/^[a-z0-9-]+$/.test(project.slug) || !project.description?.length ||
        !AUDIENCES.has(project.audience) || !['list', 'groups'].includes(project.layout) || !project.groups?.length) {
      throw new Error(`Incomplete page: ${project.url}`)
    }
    for (const group of project.groups) {
      const missing = group.resources.find((entry) => !keys.has(entry.key))
      if (!group.title || !group.resources.length || missing) throw new Error(`Page ${project.url} has a bad group: ${group.title}`)
    }
    await validateImage(project.image, directory, project.url)
  }
}

// Imports the manifest. Safe to run again: whatever already exists (matched by slug, the trash included) is
// kept as it is, so edits made in the admin since are never overwritten. The one exception: a record with no
// picture gets its card's picture, so a run from before pictures were migrated is completed.
// publish: false imports drafts (staff publish them after review); true publishes everything.
export async function importResources(payload: Payload, manifest: Manifest, directory: string, { publish }: { publish: boolean }) {
  await validateManifest(manifest, directory)

  // Content types come from the migrations (migrations/20261217_050000_starting_content_types.ts); check
  // they're all there before writing anything
  const slugs = [...new Set(manifest.resources.map((resource) => resource.contentType))]
  const { docs: types } = await payload.find({
    collection: 'content-types', where: { slug: { in: slugs } }, pagination: false, depth: 0, trash: true,
  })
  const typeId = new Map(types.map((type) => [type.slug, type.id]))
  const missingTypes = slugs.filter((slug) => !typeId.has(slug))
  if (missingTypes.length) {
    throw new Error(`Content types missing: ${missingTypes.join(', ')}. Run the migrations first (npm run payload migrate).`)
  }

  const status = { _status: publish ? ('published' as const) : ('draft' as const) }
  const report = {
    importedAt: new Date().toISOString(),
    retrievedAt: manifest.retrievedAt,
    published: publish,
    toReview: [
      'Summaries say which page and section a resource came from ("Part of Clinical Job Aids (Bubble CPAP)"); NEST360 may want their own.',
      'Content types and audiences come from scripts/migration/sources.json, per page; check the files that suit another type.',
      'Pictures are the ones on the hub\'s cards; a page or resource without one shows its PDF preview, or the icon for its content type.',
      'Running the import again keeps what exists; it does not pick up later changes on nest360.org.',
    ],
    skipped: manifest.skipped,
    resources: [] as { key: string; title: string; id: number; action: string }[],
    projects: [] as { url: string; slug: string; id: number; action: string }[],
  }

  const ids = new Map<string, number>()
  for (const resource of manifest.resources) {
    const slug = resourceSlug(resource.key)
    const existing = (await payload.find({
      collection: 'resources', where: { slug: { equals: slug } }, draft: true, trash: true, depth: 0, limit: 1,
    })).docs[0]
    let saved: Resource | undefined = existing
    let action = existing ? 'kept existing' : 'created'
    if (existing && resource.image && !existing.thumbnail) {
      saved = await addPicture(payload, 'resources', existing, { thumbnail: await uploadImage(payload, resource.image, directory) })
      action = 'added picture'
    }
    if (!saved) {
      const document = resource.resourceType === 'document' ? await uploadFile(payload, resource, directory) : undefined
      saved = await payload.create({
        collection: 'resources',
        draft: !publish,
        data: {
          title: resource.title,
          slug,
          summary: resource.summary,
          resourceType: resource.resourceType,
          document,
          videoUrl: resource.videoUrl,
          externalUrl: resource.externalUrl,
          language: resource.language,
          contentType: typeId.get(resource.contentType),
          audience: resource.audience,
          thumbnail: resource.image ? await uploadImage(payload, resource.image, directory) : undefined,
          ...status,
        },
      })
    }
    ids.set(resource.key, saved.id)
    report.resources.push({ key: resource.key, title: saved.title, id: saved.id, action })
  }

  for (const project of manifest.projects) {
    const existing = (await payload.find({
      collection: 'projects', where: { slug: { equals: project.slug } }, draft: true, trash: true, depth: 0, limit: 1,
    })).docs[0]
    let saved = existing
    let action = existing ? 'kept existing' : 'created'
    if (existing && project.image && !existing.featuredImage) {
      saved = await addPicture(payload, 'projects', existing, { featuredImage: await uploadImage(payload, project.image, directory) })
      action = 'added picture'
    }
    if (!saved) {
      saved = await payload.create({
        collection: 'projects',
        draft: !publish,
        data: {
          title: project.title,
          slug: project.slug,
          category: project.audience,
          description: richText(project.description),
          tag: await pageTag(payload, project),
          layout: project.layout,
          featuredImage: project.image ? await uploadImage(payload, project.image, directory) : undefined,
          resourceGroups: project.groups.map((group) => ({
            title: group.title,
            resources: group.resources.map((entry) => ({ resource: ids.get(entry.key)!, isNew: entry.isNew })),
          })),
          ...status,
        },
      })
    }
    report.projects.push({ url: project.url, slug: project.slug, id: saved.id, action })
  }
  return report
}

// Uploads a cached file under its original name, so downloads keep it. A document with that name and size
// is the same file from an earlier, interrupted run, and is reused.
async function uploadFile(payload: Payload, resource: ManifestResource, directory: string) {
  const data = await fs.readFile(path.join(directory, resource.file!))
  const earlier = (await payload.find({
    collection: 'documents', where: { filename: { equals: resource.filename } }, depth: 0, limit: 1,
  })).docs[0]
  if (earlier && earlier.filesize === data.length) return earlier.id
  const document = await payload.create({
    collection: 'documents',
    data: { documentType: DOCUMENT_TYPES[resource.contentType] ?? 'other' },
    file: { data, name: resource.filename!, mimetype: resource.mimetype!, size: data.length },
  })
  return document.id
}

// Uploads a card's picture to Media. One with the same name and size is the same picture (shared, or from an
// earlier run) and is reused.
async function uploadImage(payload: Payload, image: ManifestImage, directory: string) {
  const data = await fs.readFile(path.join(directory, image.file))
  const earlier = (await payload.find({
    collection: 'media', where: { filename: { equals: image.filename } }, depth: 0, limit: 1,
  })).docs[0]
  if (earlier && earlier.filesize === data.length) return earlier.id
  const media = await payload.create({
    collection: 'media',
    data: { alt: image.alt },
    file: { data, name: image.filename, mimetype: image.mimetype, size: data.length },
  })
  return media.id
}

// Adds only the picture to a record that exists, leaving it published or a draft as it is
async function addPicture<T extends { id: number; _status?: 'draft' | 'published' | null }>(
  payload: Payload,
  collection: 'resources' | 'projects',
  existing: T,
  data: { thumbnail?: number; featuredImage?: number },
) {
  return (await payload.update({
    collection, id: existing.id, data, draft: existing._status !== 'published', trash: true,
  })) as unknown as T
}

// Every project page needs a page tag; each imported page gets one named after it
async function pageTag(payload: Payload, project: ManifestProject) {
  const found = (await payload.find({ collection: 'tags', where: { name: { equals: project.title } }, depth: 0, limit: 1 })).docs[0]
  if (found?.usedFor === 'files') throw new Error(`Tag '${found.name}' is for files only; change it in the admin, then import again.`)
  if (found) return found.id
  const created = await payload.create({ collection: 'tags', data: { name: project.title, slug: `wp-${project.slug}`, usedFor: 'pages' } })
  return created.id
}
