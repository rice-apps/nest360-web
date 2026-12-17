import type { FieldHook } from 'payload'

// A slug is part of a page's address (/resources/<slug>, /stories/<slug>, /<slug>, ...), so whatever is typed
// is tidied into one: lower case, with anything other than letters and digits (spaces, slashes, punctuation)
// becoming a single "-", none at either end. "/wellthere" -> "wellthere", "Syringe Pump" -> "syringe-pump".
export const toSlug = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

// The beforeValidate hook for a slug field: tidies what was typed, or, left blank, makes one from the
// document's `from` field (its title, or a tag's name)
export const tidySlug =
  (from: 'title' | 'name' = 'title'): FieldHook =>
  ({ value, data }) => {
    const typed = typeof value === 'string' ? toSlug(value) : ''
    const source = data?.[from]
    return typed || (typeof source === 'string' ? toSlug(source) : value)
  }
