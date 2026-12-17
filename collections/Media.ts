import { staffWrites } from '../lib/staffAccess'
import type { CollectionConfig } from 'payload'
import { adminGroups } from '../lib/adminGroups'

// Images only. Downloadable files go in Documents.
export const Media: CollectionConfig = {
  slug: 'media',
  // Deleting moves to the trash; administrators can restore or delete permanently (lib/staffAccess.ts)
  trash: true,
  admin: {
    group: adminGroups.files,
    defaultColumns: ['filename', 'alt', 'updatedAt'],
    listSearchableFields: ['filename', 'alt'], // what the list's search box looks in
  },
  // Public can read; creating, editing and deleting require login (Payload's default)
  access: {
    ...staffWrites,
    read: () => true,
  },
  upload: {
    mimeTypes: ['image/*'],
    adminThumbnail: 'thumbnail',
    imageSizes: [
      {
        name: 'thumbnail',
        width: 400,
        height: 300,
        position: 'centre',
      },
    ],
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
      admin: {
        description: 'Describe the image for screen readers and slow connections.',
      },
    },
  ],
}
