import type { Field } from 'payload'

// Who a resource or project page is for. One list for both, so they can't drift; the site's labels and
// colours for them are AUDIENCE_TAGS in lib/tagColors.ts.
export const AUDIENCE_OPTIONS = [
  { label: 'Healthcare professionals & BMETs', value: 'healthcare' },
  { label: 'Innovators & manufacturers', value: 'innovators' },
  { label: 'Implementors', value: 'implementors' },
  { label: 'Families', value: 'families' },
] as const

export type Audience = (typeof AUDIENCE_OPTIONS)[number]['value']

// A resource can be for several audiences, or (left empty) for everyone
export const audienceField: Field = {
  name: 'audience',
  type: 'select',
  hasMany: true,
  index: true,
  options: [...AUDIENCE_OPTIONS],
  admin: {
    position: 'sidebar',
    description: 'Who it’s for. Leave empty if it’s for everyone.',
  },
}
