import type { ContentType, Resource } from '@/payload-types'

// The default pictures for resources without a thumbnail (drawn in components/ResourceIcon.tsx). Names and
// labels only, so collection configs can offer them without loading React.
export const RESOURCE_ICONS = {
  document: 'Document',
  spreadsheet: 'Spreadsheet',
  slides: 'Slides',
  video: 'Video',
  link: 'Link',
  publication: 'Publication',
  module: 'Module',
  'job-aid': 'Job aid',
  poster: 'Poster',
  scenario: 'Scenario',
  guideline: 'Guideline',
  course: 'Course',
  form: 'Form',
  dashboard: 'Dashboard',
  toolkit: 'Toolkit',
} as const

export type ResourceIconName = keyof typeof RESOURCE_ICONS

export const isResourceIcon = (value: unknown): value is ResourceIconName =>
  typeof value === 'string' && value in RESOURCE_ICONS

const SPREADSHEETS = ['text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
const SLIDES = ['application/vnd.openxmlformats-officedocument.presentationml.presentation']

// The default picture for a resource without a thumbnail, and the words under it:
// 1. its content type's icon (chosen by staff in the admin), labelled with the type, e.g. "Job Aids";
// 2. otherwise one for its format: a spreadsheet or slides file, else the resource type.
export function resourceIcon({
  resourceType,
  contentType,
  mimeType,
}: {
  resourceType: Resource['resourceType']
  contentType?: Pick<ContentType, 'title' | 'icon'> | null
  mimeType?: string | null
}): { name: ResourceIconName; label: string } {
  if (contentType && isResourceIcon(contentType.icon)) return { name: contentType.icon, label: contentType.title }
  if (mimeType && SPREADSHEETS.includes(mimeType)) return { name: 'spreadsheet', label: 'Spreadsheet' }
  if (mimeType && SLIDES.includes(mimeType)) return { name: 'slides', label: 'Slides' }
  switch (resourceType) {
    case 'video':
      return { name: 'video', label: 'Video' }
    case 'link':
      return { name: 'link', label: 'Outside link' }
    case 'publication':
      return { name: 'publication', label: 'Publication' }
    default:
      return { name: 'document', label: 'Document' }
  }
}
