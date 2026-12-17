import { staffWrites } from '../lib/staffAccess'
import type { CollectionConfig } from 'payload'
import { tidySlug } from '../fields/slug'
import { adminGroups } from '../lib/adminGroups'

export const Tags: CollectionConfig = {
  slug: 'tags',
  // Deleting moves to the trash; administrators can restore or delete permanently (lib/staffAccess.ts)
  trash: true,
  admin: {
    group: adminGroups.tagging,
    listSearchableFields: ['name', 'slug'], // what the list's search box looks in
    useAsTitle: 'name',
    defaultColumns: ['name', 'usedFor'],
  },
  // Public can read; creating, editing and deleting require login (Payload's default)
  access: {
    ...staffWrites,
    read: () => true,
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      unique: true,
    },
    {
      // Keeps page tags and file tags apart: each tag field only offers tags meant for it
      name: 'usedFor',
      type: 'radio',
      label: 'Use this tag for',
      required: true,
      defaultValue: 'pages',
      options: [
        { label: 'Pages', value: 'pages' },
        { label: 'Files', value: 'files' },
        { label: 'Both pages and files', value: 'both' },
      ],
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
        description: 'Used in URLs. Filled in from the name if left blank.',
      },
      hooks: {
        beforeValidate: [tidySlug('name')],
      },
    },
  ],
}
