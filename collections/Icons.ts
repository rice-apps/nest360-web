import type { CollectionConfig } from 'payload'

import { staffWrites } from '../lib/staffAccess'
import { adminGroups } from '../lib/adminGroups'

// Small reusable graphics such as section icons and symbols. Photos and logos go in Media.
export const Icons: CollectionConfig = {
  slug: 'icons',
  // Deleting moves to the trash; administrators can restore or delete permanently (lib/staffAccess.ts)
  trash: true,
  admin: {
    group: adminGroups.files,
    defaultColumns: ['filename', 'alt', 'updatedAt'],
    listSearchableFields: ['filename', 'alt'], // what the list's search box looks in
    useAsTitle: 'filename',
  },
  // Public can read; creating, editing and deleting require login (Payload's default)
  access: {
    ...staffWrites,
    read: () => true,
  },
  upload: {
    mimeTypes: ['image/svg+xml', 'image/png'],
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
      admin: {
        description: 'Describe the icon for screen readers.',
      },
    },
  ],
}
