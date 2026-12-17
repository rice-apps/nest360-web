import { staffWrites } from '../lib/staffAccess'
import type { CollectionConfig, FieldHook } from 'payload'

import { publishedOrLoggedIn } from '../lib/preview'
import { audienceField } from '../fields/audience'
import { tidySlug } from '../fields/slug'
import { adminGroups } from '../lib/adminGroups'

type Sibling = { resourceType?: string } | undefined

const showFor =
  (...types: string[]) =>
  (_: unknown, siblingData: Sibling) =>
    types.includes(siblingData?.resourceType ?? '')

// Payload 3.92 returns a page once per array row it has (a join into an array repeats the parent per row),
// so drop the repeats. The joins' higher limit keeps repeats from crowding real pages off the first page.
const dropRepeatedJoins: FieldHook = ({ value }) => {
  if (!value?.docs) return value
  const seen = new Set()
  const docs = value.docs.filter((doc: number | { id: number }) => {
    const id = typeof doc === 'object' ? doc.id : doc
    return seen.has(id) ? false : (seen.add(id), true)
  })
  // Payload's count includes the repeats too. With everything on one page the real count is just the
  // list's length; otherwise take off the repeats removed here.
  if (typeof value.totalDocs !== 'number') return { ...value, docs }
  const totalDocs = value.hasNextPage ? value.totalDocs - (value.docs.length - docs.length) : docs.length
  return { ...value, docs, totalDocs }
}

// One file, video, outside link or publication, saved once and searchable on its own.
// Project and technology pages don't hold resources: they list them in their resourceGroups, so one
// resource can appear on several pages, and editing it here updates every page that shows it.
export const Resources: CollectionConfig = {
  slug: 'resources',
  // Deleting moves to the trash; administrators can restore or delete permanently (lib/staffAccess.ts)
  trash: true,
  admin: {
    group: adminGroups.content,
    listSearchableFields: ['title', 'slug'], // what the list's search box looks in
    useAsTitle: 'title',
    defaultColumns: ['title', 'contentType', 'resourceType', 'language', 'updatedAt'],
    description: 'Individual searchable documents, videos, links, and publications.',
  },
  // Staff see drafts and published resources; the public only sees published ones
  access: {
    ...staffWrites,
    read: publishedOrLoggedIn,
  },
  versions: {
    drafts: true,
  },
  fields: [
    // Basic information
    {
      name: 'title',
      type: 'text',
      required: true,
      index: true,
      admin: {
        description: 'The link text visitors see, e.g. "Canta V8-WN-NS".',
      },
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
        description: 'Used in URLs. Filled in from the title if left blank.',
      },
      hooks: {
        beforeValidate: [tidySlug('title')],
      },
    },
    {
      name: 'summary',
      type: 'textarea',
      required: true,
      admin: {
        description: 'One or two sentences on what this is and who it is for. Used in search results.',
      },
    },

    // Resource type. Only the fields for the chosen type are shown, and hidden ones are not validated.
    {
      name: 'resourceType',
      type: 'select',
      required: true,
      index: true,
      defaultValue: 'document',
      options: [
        { label: 'Document / PDF', value: 'document' },
        { label: 'Video', value: 'video' },
        { label: 'External Link', value: 'link' },
        { label: 'Publication', value: 'publication' },
      ],
    },
    {
      name: 'document',
      type: 'upload',
      relationTo: 'documents',
      admin: {
        condition: showFor('document', 'publication'),
        description: 'The uploaded file. Optional for a publication: visitors are sent to its external URL.',
      },
      validate: (value: unknown, { siblingData }: { siblingData: Sibling }) =>
        siblingData?.resourceType === 'document' && !value ? 'Choose or upload a file.' : true,
    },
    {
      name: 'videoUrl',
      type: 'text',
      admin: {
        condition: showFor('video'),
        description: 'YouTube, Vimeo, or another video URL.',
      },
      validate: (value: unknown, { siblingData }: { siblingData: Sibling }) =>
        siblingData?.resourceType === 'video' && !value ? 'Enter the video URL.' : true,
    },
    {
      name: 'externalUrl',
      type: 'text',
      admin: {
        condition: showFor('link', 'publication'),
        description:
          'Full web address, starting with https://. For a publication, the paper\'s page (e.g. Springer, Google Scholar), which the Research Publications card opens.',
      },
      validate: (value: unknown, { siblingData }: { siblingData: Sibling }) => {
        if ((siblingData?.resourceType === 'link' || siblingData?.resourceType === 'publication') && !value)
          return 'Enter the web address.'
        // Only real web addresses: visitors click this, so "www.…" (a broken link) or "javascript:" is refused
        if (value && !/^https?:\/\/\S+$/i.test(String(value))) return 'Start the address with https://'
        return true
      },
    },
    {
      name: 'thumbnail',
      type: 'upload',
      relationTo: 'media',
      admin: {
        description:
          'Optional. PDFs already get a preview of their first page; set this to use a different picture. Publications without either show a plain color block in the Research Publications gallery.',
      },
    },

    // Classification
    {
      name: 'language',
      type: 'select',
      required: true,
      index: true,
      defaultValue: 'en',
      options: [
        { label: 'English', value: 'en' },
        { label: 'French', value: 'fr' },
        { label: 'Portuguese', value: 'pt' },
        { label: 'Swahili', value: 'sw' },
      ],
    },
    {
      name: 'contentType',
      type: 'relationship',
      relationTo: 'content-types',
      label: 'Content type',
      index: true,
      admin: {
        position: 'sidebar',
        description: 'What kind of resource it is, e.g. "Job Aids". The resource library filters by it.',
      },
    },
    audienceField,
    {
      name: 'tags',
      type: 'relationship',
      relationTo: 'tags',
      hasMany: true,
      admin: {
        description: 'Add relevant country, subject, and audience tags. Only tags set to be used for files are offered.',
      },
      // Offers only file tags, and rejects others on save
      filterOptions: { usedFor: { in: ['files', 'both'] } },
    },
    // "New" is set per group on each project (resourceGroups.resources.isNew), not here

    // Publication details
    {
      name: 'authors',
      type: 'text',
      admin: {
        condition: showFor('publication'),
        description: 'Author names, entered in a consistent citation format.',
      },
    },
    {
      name: 'journalOrPublisher',
      type: 'text',
      admin: {
        condition: showFor('publication'),
      },
    },
    {
      name: 'publicationDate',
      type: 'date',
      admin: {
        condition: showFor('publication'),
        date: {
          pickerAppearance: 'dayOnly',
          displayFormat: 'MMMM yyyy',
        },
      },
    },
    {
      name: 'doi',
      type: 'text',
      admin: {
        condition: showFor('publication'),
        description: 'Digital Object Identifier, if available.',
      },
    },
    {
      name: 'citation',
      type: 'textarea',
      admin: {
        condition: showFor('publication'),
        description: 'Full citation, if different from the fields above.',
      },
    },

    // The other direction of each project's and technology's resourceGroups. Read-only: nothing is stored
    // here, so adding a resource to a page is done on that page.
    {
      name: 'projects',
      type: 'join',
      collection: 'projects',
      on: 'resourceGroups.resources.resource',
      defaultLimit: 100,
      hooks: { afterRead: [dropRepeatedJoins] },
      admin: {
        description: 'Project pages that list this resource. Add it to a page from that project.',
      },
    },
    {
      name: 'technologies',
      type: 'join',
      collection: 'technologies',
      on: 'resourceGroups.resources.resource',
      defaultLimit: 100,
      hooks: { afterRead: [dropRepeatedJoins] },
      admin: {
        description: 'Technology pages that list this resource. Add it to a page from that technology.',
      },
    },
  ],
}
