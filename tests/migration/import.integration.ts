// The resource importer (scripts/migration/import-resources.ts) against the site's real collections, in a
// throwaway SQLite database with throwaway upload folders. Synthetic files only, never NEST360 content.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createLocalReq, getPayload } from 'payload'
import sharp from 'sharp'

import { importResources, type Manifest, type ManifestImage, type ManifestResource } from '../../scripts/migration/import-resources'
import { migrationConfig } from '../../scripts/migration/local-config'
import * as startingContentTypes from '../../migrations/20261217_050000_starting_content_types'

// Synthetic one-page PDF
function fixturePdf() {
  const stream = 'BT /F1 16 Tf 50 700 Td (Migration test fixture) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let output = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, i) => { offsets.push(Buffer.byteLength(output)); output += `${i + 1} 0 obj\n${object}\nendobj\n` })
  const xref = Buffer.byteLength(output)
  output += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
  output += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(output)
}

const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nest360-migration-test-'))
await fs.mkdir(path.join(directory, 'downloads'))
async function cache(data: Buffer, extension: string) {
  const sha256 = createHash('sha256').update(data).digest('hex')
  const file = `downloads/${sha256}.${extension}`
  await fs.writeFile(path.join(directory, file), data)
  return { file, sha256 }
}
const pdf = fixturePdf()
const csv = Buffer.from('Variable,Label\nage,Age in days\n')
const pdfFile = await cache(pdf, 'pdf')
// A hub card's picture
const picture: ManifestImage = {
  ...(await cache(await sharp({ create: { width: 60, height: 40, channels: 3, background: '#82cdbf' } }).jpeg().toBuffer(), 'jpg')),
  mimetype: 'image/jpeg', filename: 'test-card.jpg', alt: 'A test card picture',
}

const guide: ManifestResource = {
  key: 'file:https://nest360.org/wp-content/uploads/test-guide.pdf', title: 'Test guide', summary: 'Part of Test page (Guides).',
  resourceType: 'document', contentType: 'job-aids', audience: ['healthcare', 'families'], language: 'en',
  fileUrl: 'https://nest360.org/wp-content/uploads/test-guide.pdf', mimetype: 'application/pdf', filename: 'test-guide.pdf', ...pdfFile,
}
const dictionary: ManifestResource = {
  key: 'file:https://nest360.org/wp-content/uploads/test-dictionary.csv', title: 'Test dictionary', summary: 'Part of Test page (Data).',
  resourceType: 'document', contentType: 'surveys-forms', audience: ['healthcare'], language: 'pt',
  fileUrl: 'https://nest360.org/wp-content/uploads/test-dictionary.csv', mimetype: 'text/csv', filename: 'test-dictionary.csv',
  ...(await cache(csv, 'csv')),
}
const video: ManifestResource = {
  key: 'video:https://vimeo.com/1', title: 'Test video', summary: 'Part of Test page (Guides).',
  resourceType: 'video', contentType: 'videos', audience: ['healthcare'], language: 'en', videoUrl: 'https://vimeo.com/1',
}
const link: ManifestResource = {
  key: 'link:http://example.org', title: 'Test toolkit', summary: 'An off-site card.',
  resourceType: 'link', contentType: 'toolkits', audience: ['implementors'], language: 'en', externalUrl: 'http://example.org',
  image: picture,
}
const manifest: Manifest = {
  version: 2, retrievedAt: '2026-12-16T00:00:00Z', skipped: [{ page: 'https://nest360.org/project/test-page/', url: 'https://nest360.org/dead/', reason: '404' }],
  resources: [guide, dictionary, video, link],
  projects: [{
    url: 'https://nest360.org/project/test-page/', slug: 'test-page', title: 'Test page', audience: 'healthcare',
    description: ['Synthetic introduction.'], layout: 'groups', image: picture,
    groups: [
      { title: 'Guides', resources: [{ key: guide.key, isNew: true }, { key: video.key, isNew: false }] },
      { title: 'Data', resources: [{ key: dictionary.key, isNew: false }] },
    ],
  }, {
    url: 'https://nest360.org/project/other-page/', slug: 'other-page', title: 'Other page', audience: 'families',
    description: ['Shares the guide.'], layout: 'list', groups: [{ title: 'Other page', resources: [{ key: guide.key, isNew: false }] }],
  }],
}

const payload = await getPayload({ config: migrationConfig(directory) })
const count = async (collection: 'resources' | 'documents' | 'projects') => (await payload.count({ collection })).totalDocs
try {
  // 1. Nothing is written when anything is wrong: a damaged cached file, or the content types not there yet
  await fs.writeFile(path.join(directory, guide.file!), '<html>Not found</html>')
  await assert.rejects(importResources(payload, manifest, directory, { publish: false }), /damaged/)
  await fs.writeFile(path.join(directory, guide.file!), pdf)
  await assert.rejects(importResources(payload, manifest, directory, { publish: false }), /Content types missing/)
  assert.equal(await count('resources'), 0)

  // 2. Imported as drafts, with their content type, audience and language; each file uploaded once, unchanged
  await startingContentTypes.up({ payload, req: await createLocalReq({}, payload) } as Parameters<typeof startingContentTypes.up>[0])
  const first = await importResources(payload, manifest, directory, { publish: false })
  assert.ok(first.resources.every((resource) => resource.action === 'created'))
  assert.deepEqual(first.skipped, manifest.skipped, 'Skipped links are reported')
  assert.equal(await count('documents'), 2)
  const resources = await payload.find({ collection: 'resources', draft: true, depth: 1, sort: 'title' })
  assert.deepEqual(resources.docs.map((r) => r.title), ['Test dictionary', 'Test guide', 'Test toolkit', 'Test video'])
  assert.ok(resources.docs.every((r) => r._status === 'draft'))
  const saved = Object.fromEntries(resources.docs.map((r) => [r.title, r]))
  assert.deepEqual(saved['Test guide'].audience, ['healthcare', 'families'])
  assert.equal(typeof saved['Test guide'].contentType === 'object' && saved['Test guide'].contentType?.slug, 'job-aids')
  assert.equal(saved['Test dictionary'].language, 'pt')
  assert.equal(saved['Test video'].videoUrl, 'https://vimeo.com/1')
  assert.equal(saved['Test toolkit'].externalUrl, 'http://example.org')
  const csvDocument = saved['Test dictionary'].document
  assert.ok(csvDocument && typeof csvDocument === 'object' && csvDocument.mimeType === 'text/csv', 'CSV files are accepted')
  const pdfDocument = saved['Test guide'].document
  assert.ok(pdfDocument && typeof pdfDocument === 'object')
  assert.equal(pdfDocument.filename, 'test-guide.pdf', 'Uploaded under its original name')
  assert.deepEqual(await fs.readFile(path.join(directory, 'documents', pdfDocument.filename!)), pdf, 'Original bytes survive the upload')
  assert.equal((await payload.find({ collection: 'resources', overrideAccess: false })).totalDocs, 0, 'Drafts are not public')

  // 3. Pages keep their groups, order and "new" marks; a shared file is one resource on both pages
  const page = await payload.find({ collection: 'projects', where: { slug: { equals: 'test-page' } }, draft: true, depth: 0 })
  const groups = page.docs[0].resourceGroups ?? []
  assert.deepEqual(groups.map((g) => g.title), ['Guides', 'Data'])
  assert.deepEqual(groups[0].resources.map((r) => [r.resource, r.isNew]), [[saved['Test guide'].id, true], [saved['Test video'].id, false]])
  assert.equal(page.docs[0].category, 'healthcare')
  const other = await payload.find({ collection: 'projects', where: { slug: { equals: 'other-page' } }, draft: true, depth: 0 })
  assert.equal(other.docs[0].resourceGroups?.[0].resources[0].resource, saved['Test guide'].id)

  // Cards' pictures: the page's featured image, an off-site card's thumbnail; uploaded once though used twice
  // (Media also holds the PDF previews, so only pictures named like the card's are counted)
  const cardPictures = () => payload.find({ collection: 'media', where: { filename: { like: 'test-card' } }, depth: 0 })
  const media = await cardPictures()
  assert.deepEqual(media.docs.map((m) => [m.filename, m.alt]), [['test-card.jpg', 'A test card picture']])
  assert.equal(page.docs[0].featuredImage, media.docs[0].id)
  assert.equal(typeof saved['Test toolkit'].thumbnail === 'object' && saved['Test toolkit'].thumbnail?.id, media.docs[0].id)
  assert.equal(other.docs[0].featuredImage ?? null, null, 'No picture on its card, none on the page')

  // 4. Running again creates nothing and keeps staff edits. The one thing it adds: a picture to a record
  // without one (here, the other page's card now has one)
  await payload.update({ collection: 'resources', id: saved['Test guide'].id, draft: true, data: { title: 'Reviewed title' } })
  const withPicture = { ...manifest, projects: manifest.projects.map((p) => ({ ...p, image: picture })) }
  const second = await importResources(payload, withPicture, directory, { publish: false })
  assert.ok(second.resources.every((r) => r.action === 'kept existing'))
  assert.deepEqual(second.projects.map((p) => p.action), ['kept existing', 'added picture'])
  assert.deepEqual([await count('resources'), await count('documents'), await count('projects')], [4, 2, 2])
  assert.equal((await cardPictures()).totalDocs, 1, 'The picture is reused, not uploaded again')
  assert.equal((await payload.findByID({ collection: 'resources', id: saved['Test guide'].id, draft: true })).title, 'Reviewed title')
  const otherNow = await payload.findByID({ collection: 'projects', id: other.docs[0].id, draft: true, depth: 0 })
  assert.equal(otherNow.featuredImage, media.docs[0].id)
  assert.equal(otherNow._status, 'draft', 'Still a draft')

  // 5. Publishing: a resource added later and imported with publish is public; the earlier drafts stay drafts
  const late: ManifestResource = { ...link, key: 'link:https://example.org/late', title: 'Late link', externalUrl: 'https://example.org/late' }
  await importResources(payload, { ...manifest, resources: [...manifest.resources, late] }, directory, { publish: true })
  const visible = await payload.find({ collection: 'resources', overrideAccess: false })
  assert.deepEqual(visible.docs.map((r) => r.title), ['Late link'])

  console.log('PASS: refuses damaged files and missing content types before writing; drafts with content type, audience and language; PDF and CSV uploads intact under their names; groups, order and "new" marks; shared files once; card pictures as featured images and thumbnails, added to earlier imports; reruns keep edits; publish option.')
} finally {
  await payload.destroy()
  await fs.rm(directory, { recursive: true, force: true })
}
