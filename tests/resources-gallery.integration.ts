// Checks the /resources gallery's data (getResourcePage in lib/data/resources.ts) over a catalog bigger than
// one database page, using a throwaway database. Regression test for the old newest-100 cap, where an older
// published resource vanished from search results even though the search index found it.
//
//   npm run test:resources-gallery
//
// Like tests/search.integration.ts: getPayload() reuses the first database a program opens, so opening the
// throwaway database below first makes getResourcePage() use it. The real local.db, DATABASE_URL and S3
// are never touched.

import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { searchPlugin } from '@payloadcms/plugin-search'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { buildConfig, createLocalReq, getPayload } from 'payload'
import sharp from 'sharp'

import { collections } from '../collections'
import { getResourcePage, RESOURCES_PER_PAGE, type ResourcePageOptions } from '../lib/data/resources'
import { NO_FILTERS } from '../lib/resourceFilters'
import * as startingContentTypes from '../migrations/20261217_050000_starting_content_types'
import { searchPluginConfig } from '../lib/searchIndex'

const directory = await mkdtemp(path.join(os.tmpdir(), 'nest360-gallery-test-'))

// The site's own collections and search setup, with a throwaway SQLite database and upload folders
const config = buildConfig({
  secret: randomBytes(32).toString('hex'),
  db: sqliteAdapter({ client: { url: `file:${path.join(directory, 'test.db')}` } }),
  editor: lexicalEditor(),
  sharp,
  collections: collections.map((collection) =>
    collection.upload
      ? {
          ...collection,
          upload: {
            ...(typeof collection.upload === 'object' ? collection.upload : {}),
            staticDir: path.join(directory, collection.slug),
          },
        }
      : collection,
  ),
  plugins: [searchPlugin(searchPluginConfig)],
  admin: { user: 'users', disable: true },
  typescript: { autoGenerate: false },
})
const payload = await getPayload({ config })

const gallery = (options: Partial<ResourcePageOptions> = {}) =>
  getResourcePage({ ...NO_FILTERS, page: 1, ...options })
// The titles of the curated project pages ("collections") on the first page of the gallery
const collectionTitles = async (options: Partial<ResourcePageOptions> = {}) =>
  (await gallery({ sort: 'az', ...options })).cards.filter((card) => card.id.startsWith('project-')).map((card) => card.title)

// A rich-text description with one paragraph
const richText = (text: string) => ({
  root: {
    type: 'root', direction: null, format: '', indent: 0, version: 1,
    children: [{ type: 'paragraph', direction: null, format: '', indent: 0, version: 1, textFormat: 0, textStyle: '',
      children: [{ type: 'text', text, detail: 0, format: 0, mode: 'normal', style: '', version: 1 }] }],
  },
}) as never

// More than the old cap of 100, and several pages
const COUNT = 130

try {
  const thermal = await payload.create({ collection: 'tags', data: { name: 'Thermal Care', slug: 'thermal-care', usedFor: 'both' } })
  const videos = await payload.create({ collection: 'tags', data: { name: 'Videos', slug: 'videos', usedFor: 'both' } })

  const resource = (slug: string, title: string, extra: Record<string, unknown> = {}) =>
    payload.create({
      collection: 'resources',
      data: {
        title,
        slug,
        summary: `Summary of ${title}.`,
        resourceType: 'link',
        externalUrl: `https://example.org/${slug}`,
        language: 'en',
        _status: 'published',
        ...extra,
      },
    })

  // Created first, so it's the oldest. Its tag is only on this one resource.
  await resource('old-exact-needle', 'OldExactNeedle', { tags: [thermal.id] })
  for (let i = 1; i < COUNT; i++) {
    await resource(`filler-${i}`, `Filler resource ${i}`, { tags: i % 10 === 0 ? [videos.id] : [] })
  }
  // Neither should ever count towards the gallery's default view
  await resource('a-publication', 'A publication about needles', { resourceType: 'publication' })
  await payload.create({
    collection: 'resources',
    draft: true,
    data: { title: 'Draft needle', slug: 'draft-needle', summary: 'Not published.', resourceType: 'link', externalUrl: 'https://example.org/d', language: 'en', _status: 'draft' },
  })

  // 1. Counts and pages describe the whole published catalog, not the newest 100
  const first = await gallery()
  assert.equal(first.totalDocs, COUNT, 'Every published non-publication resource is counted')
  assert.equal(first.totalPages, Math.ceil(COUNT / RESOURCES_PER_PAGE))
  assert.equal(first.cards.length, RESOURCES_PER_PAGE)
  const last = await gallery({ page: first.totalPages })
  assert.equal(last.cards.at(-1)?.title, 'OldExactNeedle', 'The oldest resource is on the last page when sorted newest first')
  assert.equal((await gallery({ sort: 'oldest' })).cards[0]?.title, 'OldExactNeedle', '"Oldest" reaches the oldest resource')

  // 2. An exact search finds the oldest resource (the reproduced bug)
  const found = await gallery({ query: 'OldExactNeedle' })
  assert.deepEqual(found.cards.map((card) => card.title), ['OldExactNeedle'])
  assert.equal(found.totalDocs, 1)

  // 3. Filter options come from every match, not just the page shown; filters reach the whole catalog
  assert.deepEqual(first.options.tags, ['Thermal Care', 'Videos'], 'Thermal Care is offered though only the oldest resource has it')
  const thermalOnly = await gallery({ tags: ['Thermal Care'] })
  assert.deepEqual(thermalOnly.cards.map((card) => card.title), ['OldExactNeedle'])
  assert.equal((await gallery({ tags: ['Videos'] })).totalDocs, Math.floor((COUNT - 1) / 10))
  assert.equal((await gallery({ tags: ['No such tag'] })).totalDocs, 0, 'An unknown tag matches nothing rather than everything')

  // 4. Publications only show up in search results; drafts never do
  assert.deepEqual((await gallery({ query: 'needle' })).cards.map((card) => card.title).sort(), ['A publication about needles', 'OldExactNeedle'])
  assert.equal((await gallery({ query: 'nothingmatchesthis' })).totalDocs, 0)

  // 5. Curated project pages ("collections") are part of the same list: found by their own title and
  //    description, which no individual resource contains, filtered by their tag or their resources' tags,
  //    and counted, sorted and paged together with the resources
  const pages = await payload.create({ collection: 'tags', data: { name: 'Clinical Care & CPAP', slug: 'clinical-care-cpap', usedFor: 'both' } })
  const needle = (await gallery({ query: 'OldExactNeedle' })).cards[0]
  const needleId = Number(needle.id.replace('resource-', ''))
  const project = (title: string, slug: string, tag: number, description: string) =>
    payload.create({
      collection: 'projects',
      data: {
        title, slug, category: 'healthcare', tag, layout: 'list', description: richText(description), _status: 'published',
        resourceGroups: [{ title: 'Files', resources: [{ resource: needleId }] }],
      },
    })
  await project('Clinical Modules', 'clinical-modules', pages.id, 'Training modules for newborn care teams.')
  await project('Device Guides', 'device-guides', videos.id, 'Guides for keeping equipment running.')
  assert.deepEqual(await collectionTitles(), ['Clinical Modules', 'Device Guides'])
  assert.deepEqual(await collectionTitles({ query: 'Clinical Modules' }), ['Clinical Modules'], 'Found by its title')
  assert.deepEqual(await collectionTitles({ query: 'equipment' }), ['Device Guides'], 'Found by its description')
  assert.equal((await gallery({ query: 'Clinical Modules' })).totalDocs, 1, 'Only the page itself: no individual resource has that name')
  assert.deepEqual(await collectionTitles({ tags: ['Clinical Care & CPAP'] }), ['Clinical Modules'], 'Filtered by its own tag')
  assert.deepEqual(await collectionTitles({ tags: ['Thermal Care'] }), ['Clinical Modules', 'Device Guides'], "Filtered by its resources' tags")
  assert.deepEqual(await collectionTitles({ query: 'nothingmatchesthis' }), [])
  // A resource on a page isn't listed on its own any more: a search for it finds the pages, naming it
  const viaFile = await gallery({ query: 'OldExactNeedle', sort: 'az' })
  assert.deepEqual(viaFile.cards.map((card) => [card.title, card.matchedTitles]),
    [['Clinical Modules', ['OldExactNeedle']], ['Device Guides', ['OldExactNeedle']]], 'Found through the file on them')
  assert.ok(!(await gallery({ sort: 'oldest' })).cards.some((card) => card.title === 'OldExactNeedle'), 'Not listed by itself')
  // A slug typed with a slash or capitals is tidied into a working address
  const typed = await project('Well There', '/Well There/', pages.id, 'A page whose slug was typed oddly.')
  assert.equal(typed.slug, 'well-there')
  await payload.delete({ collection: 'projects', id: typed.id })
  // A collection saved as a draft stays off the site until it's published
  const draftPage = await payload.create({
    collection: 'projects', draft: true,
    data: { title: 'Unpublished Draft', slug: 'unpublished-draft', category: 'healthcare', tag: pages.id, layout: 'list', _status: 'draft' },
  })
  assert.deepEqual(await collectionTitles(), ['Clinical Modules', 'Device Guides'], 'Drafts are not listed')
  assert.equal((await payload.find({ collection: 'projects', where: { slug: { equals: 'unpublished-draft' } }, overrideAccess: false })).totalDocs, 0,
    'Nor readable by the public')
  await payload.delete({ collection: 'projects', id: draftPage.id })
  const cards = (await gallery({ sort: 'az' })).cards.filter((card) => card.id.startsWith('project-'))
  assert.ok(cards.length && cards.every((card) => card.linkIsPage && card.linkUrl?.startsWith('/resources/')), 'Collection cards open their page')
  // One list: counted together (the pages, and the resources on no page), and sorted together rather than
  // collections first
  assert.equal((await gallery()).totalDocs, COUNT - 1 + 2)
  const az = (await gallery({ sort: 'az' })).cards.map((card) => card.title)
  assert.deepEqual(az, [...az].sort((a, b) => a.localeCompare(b)), 'A–Z covers collections and resources together')
  assert.deepEqual(az.slice(0, 3), ['Clinical Modules', 'Device Guides', 'Filler resource 1'])
  const newest = (await gallery()).cards.map((card) => card.title)
  assert.deepEqual(newest.slice(0, 2), ['Device Guides', 'Clinical Modules'], 'The newest items come first, whatever their kind')
  const tagged = await gallery({ tags: ['Thermal Care'], sort: 'az' })
  assert.deepEqual(tagged.cards.map((card) => card.title), ['Clinical Modules', 'Device Guides'])
  assert.equal(tagged.totalDocs, 2)

  // 6. Cards for files and outside links aren't marked as app pages, so they get a plain <a>, which never prefetches
  assert.ok(first.cards.every((card) => !card.linkIsPage))

  // 7. A resource moved to the trash leaves the site: the gallery, search, and the collections that link it
  await payload.update({ collection: 'resources', id: needleId, data: { deletedAt: new Date().toISOString() } })
  assert.deepEqual((await gallery({ query: 'OldExactNeedle' })).cards, [], 'Not found by search, nor the pages through it')
  const linking = await payload.find({ collection: 'projects', where: { slug: { equals: 'clinical-modules' } }, depth: 2, overrideAccess: false })
  const linked = linking.docs[0]?.resourceGroups?.[0]?.resources?.[0]?.resource
  assert.ok(linked == null || typeof linked !== 'object', 'Not shown on the collection page that links it')
  await payload.update({ collection: 'resources', id: needleId, data: { deletedAt: null }, trash: true })
  assert.equal((await gallery({ query: 'OldExactNeedle' })).cards.length, 2, 'Back everywhere once restored')

  // 8. Content types, audience and language. The starting content types are created once, in order, and a
  //    staff edit survives the migration running again.
  const migrate = async () =>
    startingContentTypes.up({ payload, req: await createLocalReq({}, payload) } as Parameters<typeof startingContentTypes.up>[0])
  await migrate()
  const jobAids = (await payload.find({ collection: 'content-types', where: { slug: { equals: 'job-aids' } } })).docs[0]
  await payload.update({ collection: 'content-types', id: jobAids.id, data: { title: 'Job Aids (edited)' } })
  await migrate()
  const types = await payload.find({ collection: 'content-types', sort: '_order', pagination: false })
  assert.deepEqual(types.docs.map((type) => type.slug), startingContentTypes.STARTING_CONTENT_TYPES.map((type) => type.slug),
    'Each starting type once, in order')
  assert.equal(types.docs[1].title, 'Job Aids (edited)', 'Running again keeps a staff edit')
  const videosType = types.docs.find((type) => type.slug === 'videos')!

  await resource('pt-job-aid', 'Portuguese job aid', { contentType: jobAids.id, audience: ['healthcare'], language: 'pt' })
  await resource('family-video', 'Video for everyone', { resourceType: 'video', videoUrl: 'https://vimeo.com/1', contentType: videosType.id })
  const titles = async (options: Partial<ResourcePageOptions>) => (await gallery({ sort: 'az', ...options })).cards.map((card) => card.title)
  assert.deepEqual(await titles({ types: ['job-aids'] }), ['Portuguese job aid'], 'Filtered by content type')
  assert.deepEqual(await titles({ types: ['job-aids', 'videos'], audiences: ['families'] }), ['Video for everyone'],
    'A resource for no particular audience is for everyone; one for healthcare staff is not for families')
  assert.deepEqual(await titles({ types: ['job-aids', 'videos'], audiences: ['healthcare'] }), ['Portuguese job aid', 'Video for everyone'])
  assert.deepEqual(await titles({ languages: ['pt'] }), ['Portuguese job aid'], 'Filtered by language')
  assert.deepEqual(await collectionTitles({ audiences: ['innovators'] }), [], 'Both projects are for healthcare staff only')
  const options = (await gallery()).options
  assert.deepEqual(options.contentTypes.map((type) => type.value), ['job-aids', 'videos'], 'Only types in use, in staff order')
  assert.deepEqual(options.languages.map((language) => language.value), ['en', 'pt'])
  const card = (await gallery({ types: ['job-aids'] })).cards[0]
  assert.deepEqual([card.iconName, card.iconLabel, card.languageLabel, card.category], ['job-aid', 'Job Aids (edited)', 'Portuguese', 'healthcare'],
    "No thumbnail: its type's icon; its language and its one audience are shown")
  const link = (await gallery({ query: 'Filler', sort: 'az' })).cards[0]
  assert.deepEqual([link.iconName, link.iconLabel, link.languageLabel], ['link', 'Outside link', undefined], 'No type: the icon for its format')

  console.log(`PASS: ${COUNT} published resources: counts, pages, sort, search and tag filters all reach the whole catalog; publications and drafts handled; collections listed, filtered and sorted together with resources, drafts kept off the site; resources on a page are found through it rather than listed alone; trashed resources leave the site and return when restored; content type, audience and language filters, starting content types and default icons.`)
} finally {
  await payload.destroy()
  await rm(directory, { recursive: true, force: true })
}
