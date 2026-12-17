import type { CollectionConfig } from 'payload'

import { tidySlug } from '../fields/slug'
import { adminGroups } from '../lib/adminGroups'
import { RESOURCE_ICONS } from '../lib/resourceIcons'
import { staffWrites } from '../lib/staffAccess'

// The kinds of resource, e.g. "Modules", "Job Aids" or "Videos": the /resources gallery filters by them, and a
// resource without a thumbnail shows its type's icon. A list staff can extend in the admin, rather than names
// written into the site's code.
export const ContentTypes: CollectionConfig = {
  slug: 'content-types',
  // Deleting moves to the trash; administrators can restore or delete permanently (lib/staffAccess.ts)
  trash: true,
  // Staff drag them into the order the site lists them
  orderable: true,
  labels: { singular: 'Content Type', plural: 'Content Types' },
  admin: {
    group: adminGroups.tagging,
    useAsTitle: 'title',
    defaultColumns: ['title', 'icon', 'updatedAt'],
    description: 'Kinds of resource, e.g. Modules, Job Aids, Videos. Drag to set the order pages list them in.',
  },
  // Public can read (the site shows them); changes need an approved staff account
  access: {
    ...staffWrites,
    read: () => true,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      unique: true,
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
      name: 'icon',
      type: 'select',
      required: true,
      defaultValue: 'document',
      options: Object.entries(RESOURCE_ICONS).map(([value, label]) => ({ label, value })),
      admin: {
        position: 'sidebar',
        description: 'Shown on resources of this type that have no thumbnail.',
      },
    },
  ],
}
