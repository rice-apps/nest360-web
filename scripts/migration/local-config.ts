import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'node:path'
import { buildConfig } from 'payload'
import sharp from 'sharp'

import { collections } from '../../collections'

// Same content schemas, isolated database/uploads. Never imports app config, PostgreSQL or S3.
// Uses the app's full collection list so joins and relationships always resolve; each upload collection
// stores its files under its own folder in `directory` (media/, documents/, ...).
export function migrationConfig(directory: string) {
  return buildConfig({
    secret: 'local-resource-migration-proof-of-concept-only',
    db: sqliteAdapter({ client: { url: `file:${path.join(directory, 'local.db')}` } }),
    editor: lexicalEditor(),
    sharp,
    collections: collections.map((collection) =>
      collection.upload
        ? {
            ...collection,
            upload: {
              ...(typeof collection.upload === 'object' ? collection.upload : {}),
              staticDir: path.join(directory, collection.slug),
            },
          }
        : collection,
    ),
    admin: { disable: true, user: 'users' },
    typescript: { autoGenerate: false },
  })
}
