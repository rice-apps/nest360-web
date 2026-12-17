import type { CollectionConfig } from 'payload'

import { staffWrites } from '../lib/staffAccess'
import { adminGroups } from '../lib/adminGroups'

// Video files. Downloadable files go in Documents, images in Media.
export const Videos: CollectionConfig = {
  slug: 'videos',
  // Deleting moves to the trash; administrators can restore or delete permanently (lib/staffAccess.ts)
  trash: true,
  admin: {
    group: adminGroups.files,
    defaultColumns: ['filename', 'updatedAt'],
    listSearchableFields: ['filename'], // what the list's search box looks in
    useAsTitle: 'filename',
  },
  // Public can read; creating, editing and deleting require login (Payload's default)
  access: {
    ...staffWrites,
    read: () => true,
  },
  upload: {
    mimeTypes: ['video/mp4'],
  },
  fields: [],
}
