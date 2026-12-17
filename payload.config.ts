import { postgresAdapter } from '@payloadcms/db-postgres'
import { searchPlugin } from '@payloadcms/plugin-search'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import fs from 'fs'
import net from 'net'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { collections } from './collections'
import { Users } from './collections/Users'
import { Footer } from './globals/Footer'
import { Header } from './globals/Header'
import { searchPluginConfig } from './lib/searchIndex'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const isProduction = process.env.NODE_ENV === 'production'

// True if something accepts connections at the database URL's host and port within a second
function databaseAnswers(url: string) {
  const { hostname, port } = new URL(url)
  const socket = net.connect({ host: hostname, port: Number(port) || 5432, timeout: 1000 })
  return new Promise<boolean>((resolve) => {
    socket.once('connect', () => resolve(true))
    socket.once('timeout', () => resolve(false))
    socket.once('error', () => resolve(false))
  }).finally(() => socket.destroy())
}

// Postgres when DATABASE_URL is set. In development, a DATABASE_URL with no server behind it (such as a
// leftover .env) falls back to the SQLite file too, so `npm run dev` always starts.
const databaseUrl = process.env.DATABASE_URL
const usePostgres = Boolean(databaseUrl) && (isProduction || (await databaseAnswers(databaseUrl!)))
// Next loads this file in several places, so warn only once per process
const warned = globalThis as { warnedNoDatabase?: boolean }
if (databaseUrl && !usePostgres && !warned.warnedNoDatabase) {
  warned.warnedNoDatabase = true
  console.warn(`Nothing answers at DATABASE_URL (${new URL(databaseUrl).host}), so using local.db (SQLite) instead.`)
}

export default buildConfig({
  admin: {
    user: Users.slug,
    // Skips the login page by signing every visitor in as this user, so it only ever works under `next dev`
    autoLogin:
      process.env.NODE_ENV === 'development' && process.env.PAYLOAD_AUTOLOGIN_EMAIL
        ? { email: process.env.PAYLOAD_AUTOLOGIN_EMAIL }
        : false,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    // NEST360's logo and icon in place of Payload's (the files are in public/)
    components: {
      graphics: {
        Logo: '/components/admin/Logo#Logo',
        Icon: '/components/admin/Icon#Icon',
      },
    },
    meta: {
      // Admin browser tabs read e.g. "Dashboard - NEST360" instead of "Dashboard - Payload"
      titleSuffix: ' - NEST360',
      // The browser-tab icon, the same one the site uses
      icons: [{ rel: 'icon', type: 'image/png', url: '/nest360-icon.png' }],
    },
  },
  collections,
  globals: [Header, Footer],
  // Neither the site nor the admin uses GraphQL (both use the Local and REST APIs), so it is switched off
  // rather than left as an extra way into the data (https://payloadcms.com/docs/production/preventing-abuse)
  graphQL: { disable: true },
  // The admin's login cookie is only accepted from these sites (https://payloadcms.com/docs/authentication/cookies#csrf-attacks).
  // On Vercel: the production address and this deployment's own addresses (so preview deployments work).
  // Locally the list is empty, which Payload treats as "no check", so any port or LAN address works.
  // Not serverURL: Payload would then make upload URLs absolute, which next.config.ts's image patterns don't allow.
  csrf: process.env.VERCEL
    ? [
        'https://nest360-web.vercel.app',
        ...[process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL]
          .filter(Boolean)
          .map((host) => `https://${host}`),
      ]
    : [],
  editor: lexicalEditor(),
  // Development falls back to a fixed secret so a fresh clone runs without a .env; production must set one
  secret: process.env.PAYLOAD_SECRET || (isProduction ? '' : 'nest360-local-development-only'),
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  // Otherwise a SQLite file in the project, so `npm run dev` works with no database to install
  db: usePostgres
    ? postgresAdapter({
        push: false,
        pool: {
          // pg treats sslmode=prefer/require/verify-ca as verify-full today but warns that pg v9 will weaken
          // them to libpq's meaning. Spelling out verify-full keeps today's checks and silences the warning.
          connectionString: databaseUrl!.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/, '$1verify-full'),
          // RDS requires SSL with Amazon's CA; local Postgres doesn't
          ssl:
            process.env.DATABASE_SSL === 'true'
              ? { ca: fs.readFileSync(path.resolve(dirname, 'certs/rds-global-bundle.pem')).toString() }
              : undefined,
          // Keep low: each serverless function instance opens its own pool
          max: 5,
        },
      })
    : sqliteAdapter({
        // PAYLOAD_SQLITE_FILE points the site at another SQLite file; tests use it for a throwaway
        // database (see tests/article-page.e2e.ts). Unset, it's local.db as usual.
        client: { url: `file:${path.resolve(dirname, process.env.PAYLOAD_SQLITE_FILE || 'local.db')}` },
      }),
  sharp,
  plugins: [
    // Site search over resources, projects and articles. See lib/searchIndex.ts
    searchPlugin(searchPluginConfig),
    s3Storage({
      // Skip S3 when no bucket is configured so the app still runs locally
      enabled: Boolean(process.env.S3_BUCKET),
      collections: {
        media: { prefix: 'media' },
        documents: { prefix: 'documents' },
        icons: { prefix: 'icons' },
        videos: { prefix: 'videos' },
      },
      bucket: process.env.S3_BUCKET || '',
      // Browser uploads straight to S3, avoiding Vercel's 4.5 MB request limit
      clientUploads: true,
      config: {
        region: process.env.S3_REGION,
        credentials: {
          accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
          secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
        },
      },
    }),
    vercelBlobStorage({
      enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      collections: {
        media: { prefix: 'media' },
        documents: { prefix: 'documents' },
        icons: { prefix: 'icons' },
        videos: { prefix: 'videos' },
      },
      token: process.env.BLOB_READ_WRITE_TOKEN || '',
      clientUploads: true, // avoids Vercel's 4.5 MB upload limit
    }),
  ],
})
