import type { Resource } from '@/payload-types'

// The names of the languages a resource can be in (Resources' Language field)
export const LANGUAGES: Record<Resource['language'], string> = {
  en: 'English',
  fr: 'French',
  pt: 'Portuguese',
  sw: 'Swahili',
}
