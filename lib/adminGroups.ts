// Sidebar sections in the admin (each collection's and global's admin.group). The sidebar lists them in
// the order collections appear in collections/index.ts, then the globals.
export const adminGroups = {
  content: 'Content', // what visitors read: stories, resources, collections, technologies, pages
  files: 'Files', // uploads used by the content
  tagging: 'Tags & Authors',
  site: 'Site', // the header and footer on every page
  admin: 'Admin', // staff accounts and the search index
} as const
