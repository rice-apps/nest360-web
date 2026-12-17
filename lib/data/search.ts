import config from '@payload-config'
import { getPayload, type Payload, type Where } from 'payload'

export type SearchOptions = {
  // Words to look for. Every word must appear in the title, the text or a tag's name (not necessarily the same one).
  query?: string
  // Only results with at least one of these tags (tag slugs, e.g. from a filter in the URL)
  tags?: string[]
  // Only these kinds of results
  collections?: ('resources' | 'projects' | 'articles')[]
  limit?: number
}

// At most this many words are searched for, so a pasted paragraph can't make one search run dozens of queries
const MAX_WORDS = 8

// The words of a search, without the punctuation around them ('"Kangaroo," (care)' -> Kangaroo, care) and
// without repeats. Punctuation inside a word stays, as in "e-learning" or "Care&CPAP".
function searchWords(query: string) {
  const words = query
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean)
  return [...new Set(words.map((word) => word.toLocaleLowerCase()))].slice(0, MAX_WORDS)
}

// The conditions on the search index for these options
async function searchWhere(payload: Payload, { query = '', tags = [], collections = [] }: SearchOptions): Promise<Where> {
  const words = query.trim()

  // Tags are matched by their current name, so renaming a tag needs no re-indexing
  const tagIdsWhere = async (where: Where) =>
    (await payload.find({ collection: 'tags', where, depth: 0, limit: 100, select: {} })).docs.map((tag) => tag.id)

  const conditions: Where[] = []
  const wordList = searchWords(words)
  // Text that is only punctuation ("...") matches nothing, rather than everything
  if (words && !wordList.length) conditions.push({ id: { exists: false } })
  // Each word must appear in the title, the text or a tag's name, but the words needn't all be in the same
  // one: "kangaroo thermal" finds a kangaroo guide tagged Thermal Care
  for (const word of wordList) {
    const tagsNamed = await tagIdsWhere({ name: { like: word } })
    conditions.push({
      or: [
        { title: { like: word } },
        { content: { like: word } },
        ...(tagsNamed.length ? [{ tags: { in: tagsNamed } }] : []),
      ],
    })
  }
  if (tags.length) {
    conditions.push({ tags: { in: await tagIdsWhere({ slug: { in: tags } }) } })
  }
  if (collections.length) {
    // `in` isn't supported on doc.relationTo, so match each kind separately
    conditions.push({ or: collections.map((collection) => ({ 'doc.relationTo': { equals: collection } })) })
  }
  return { and: conditions }
}

// Searches published resources, projects and articles (the index kept by the search plugin, see
// lib/searchIndex.ts). Each result has its title, slug, summary, kind (doc.relationTo) and tags.
export async function search({ limit = 20, ...options }: SearchOptions = {}) {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'search',
    where: await searchWhere(payload, options),
    sort: '-priority',
    limit,
    depth: 1,
    overrideAccess: false,
    select: { title: true, slug: true, summary: true, doc: true, tags: true },
    populate: { tags: { name: true, slug: true } },
  })
  return docs
}

// The ids of every document of one kind that matches the words, with no limit. For galleries that filter,
// sort and paginate the matches themselves (see getResourcePage in lib/data/resources.ts).
export async function searchIds(query: string, collection: 'resources' | 'projects' | 'articles') {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'search',
    where: await searchWhere(payload, { query, collections: [collection] }),
    pagination: false,
    depth: 0,
    overrideAccess: false,
    select: { doc: true },
  })
  return docs.map(({ doc }) => (typeof doc.value === 'object' ? doc.value.id : doc.value))
}
