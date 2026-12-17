import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import type { ResourceIconName } from '../lib/resourceIcons'

// The content types staff start with: NEST360's own list (their resources spreadsheet), in its order, then
// the kinds the resource hub's pages also hold. Staff rename, reorder, add or remove them in the admin.
// The migration importer (scripts/migration) files resources under these slugs.
export const STARTING_CONTENT_TYPES: { title: string; slug: string; icon: ResourceIconName }[] = [
  { title: 'Modules', slug: 'modules', icon: 'module' },
  { title: 'Job Aids', slug: 'job-aids', icon: 'job-aid' },
  { title: 'Videos', slug: 'videos', icon: 'video' },
  { title: 'Posters', slug: 'posters', icon: 'poster' },
  { title: 'Scenarios', slug: 'scenarios', icon: 'scenario' },
  { title: 'Guidelines', slug: 'guidelines', icon: 'guideline' },
  { title: 'Online Course', slug: 'online-course', icon: 'course' },
  { title: 'Course Materials', slug: 'course-materials', icon: 'course' },
  { title: 'Surveys & Forms', slug: 'surveys-forms', icon: 'form' },
  { title: 'Toolkits', slug: 'toolkits', icon: 'toolkit' },
  { title: 'Dashboards', slug: 'dashboards', icon: 'dashboard' },
  { title: 'Reports', slug: 'reports', icon: 'dashboard' },
]

// Data only. Creates the ones that are missing, in this order (Payload appends each to the drag order), so it
// can run again and never undoes a staff edit. The trash counts: a type staff deleted isn't brought back.
export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  for (const type of STARTING_CONTENT_TYPES) {
    const { totalDocs } = await payload.count({
      collection: 'content-types', where: { slug: { equals: type.slug } }, trash: true, req,
    })
    if (!totalDocs) await payload.create({ collection: 'content-types', data: type, req })
  }
}

// Removes the starting types that no resource uses; ones in use stay, so no resource loses its type
export async function down({ payload, req }: MigrateDownArgs): Promise<void> {
  for (const { slug } of STARTING_CONTENT_TYPES) {
    const { docs } = await payload.find({ collection: 'content-types', where: { slug: { equals: slug } }, trash: true, limit: 1, req })
    if (!docs[0]) continue
    const { totalDocs } = await payload.count({ collection: 'resources', where: { contentType: { equals: docs[0].id } }, trash: true, req })
    if (!totalDocs) await payload.delete({ collection: 'content-types', id: docs[0].id, req })
  }
}
