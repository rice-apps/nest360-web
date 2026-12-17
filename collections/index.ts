import type { CollectionConfig } from 'payload'

import { Articles } from './Articles'
import { Authors } from './Authors'
import { ContentTypes } from './ContentTypes'
import { Documents } from './Documents'
import { Icons } from './Icons'
import { Media } from './Media'
import { Pages } from './Pages'
import { Projects } from './Projects'
import { Resources } from './Resources'
import { Tags } from './Tags'
import { Technologies } from './Technologies'
import { Users } from './Users'
import { Videos } from './Videos'

// Every collection, shared by payload.config.ts and the migration's isolated config
// (scripts/migration/local-config.ts). Payload checks joins and relationships across collections when it
// starts, so a config that leaves one out fails to load: add new collections here, not to one config only.
export const collections: CollectionConfig[] = [
  // In sidebar order (lib/adminGroups.ts): Content, Files, Tags & Authors (content types too), Admin
  Articles,
  Resources,
  Projects,
  Technologies,
  Pages,
  Media,
  Documents,
  Videos,
  Icons,
  ContentTypes,
  Tags,
  Authors,
  Users,
]
