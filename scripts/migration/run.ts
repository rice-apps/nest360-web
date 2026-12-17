// Imports .migration/manifest.json (from npm run migration:prepare). See docs/runbook.md.
//
//   npm run migration:import preview       local copy in .migration/preview.db, everything published
//   npm run migration:import app           DATABASE_URL and Blob/S3 from .env, as drafts
//   npm run migration:import app publish   the same, published
//   npm run migration:import menus         saves DATABASE_URL's header and footer (read-only) for the preview
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createLocalReq, getPayload } from 'payload'

import { importResources, type Manifest, validateManifest } from './import-resources'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const directory = path.join(root, '.migration')
// `payload run` passes on plain words only (not --flags)
const [target = 'preview', ...options] = process.argv.slice(2)
const globalsFile = path.join(directory, 'globals.json')

if (target === 'menus') {
  // Its own process: the site's config picks its database when loaded, and the preview needs a different one
  const { default: config } = await import('../../payload.config')
  const payload = await getPayload({ config })
  try {
    const [header, footer] = await Promise.all([
      payload.findGlobal({ slug: 'header', depth: 0 }),
      payload.findGlobal({ slug: 'footer', depth: 0 }),
    ])
    await fs.writeFile(globalsFile, JSON.stringify({ header, footer }, null, 2) + '\n')
    console.log(`Saved the header and footer to ${path.relative(root, globalsFile)}.`)
  } finally {
    await payload.destroy()
  }
  process.exit(0)
}

if (target === 'preview') {
  if (process.env.DATABASE_URL) {
    execFileSync('npx', ['payload', 'run', 'scripts/migration/run.ts', 'menus'], { cwd: root, stdio: 'inherit' })
  }
  // Before the config loads: empty values keep Neon, Blob and S3 out even when .env sets them
  Object.assign(process.env, { PAYLOAD_SQLITE_FILE: '.migration/preview.db', DATABASE_URL: '', S3_BUCKET: '', BLOB_READ_WRITE_TOKEN: '' })
} else if (target === 'app') {
  if (!process.env.DATABASE_URL) throw new Error('The app target imports into DATABASE_URL, which is not set.')
  // Without Blob or S3 the files would be saved on this computer only, while the shared database pointed at them
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.S3_BUCKET) {
    throw new Error('Set BLOB_READ_WRITE_TOKEN (or S3) in .env first: files must go to shared storage, not this computer.')
  }
} else {
  throw new Error(`Unknown target "${target}". Use preview or app.`)
}
const publish = target === 'preview' || options.includes('publish')

const manifest = JSON.parse(await fs.readFile(path.join(directory, 'manifest.json'), 'utf8')) as Manifest
await validateManifest(manifest, directory)
const { default: config } = await import('../../payload.config')
const payload = await getPayload({ config })
try {
  if (target === 'preview') {
    // The preview's schema is pushed, not migrated, so add the starting content types here
    const { up } = await import('../../migrations/20261217_050000_starting_content_types')
    await up({ payload, req: await createLocalReq({}, payload) } as Parameters<typeof up>[0])
    await copyMenus(payload)
  } else {
    payload.logger.info(`Importing into ${new URL(process.env.DATABASE_URL!).host} as ${publish ? 'published' : 'drafts'}`)
  }
  const report = await importResources(payload, manifest, directory, { publish })
  await fs.writeFile(path.join(directory, `report-${target}.json`), JSON.stringify(report, null, 2) + '\n')
  const created = report.resources.filter((resource) => resource.action === 'created').length
  console.log(
    `${report.projects.length} pages and ${report.resources.length} resources (${created} new). ` +
      `${report.skipped.length} links skipped. See .migration/report-${target}.json.`,
  )
  if (target === 'preview') {
    console.log('Browse it: PAYLOAD_SQLITE_FILE=.migration/preview.db DATABASE_URL= BLOB_READ_WRITE_TOKEN= npm run dev')
  }
} finally {
  await payload.destroy()
}

// Fills the preview's empty header and footer from globals.json, without logos (they live in the other storage)
async function copyMenus(payload: Awaited<ReturnType<typeof getPayload>>) {
  const saved = await fs.readFile(globalsFile, 'utf8').then(JSON.parse, () => null)
  if (!saved) return
  const header = await payload.findGlobal({ slug: 'header', depth: 0 })
  if (!header.navItems?.length) {
    await payload.updateGlobal({ slug: 'header', data: withoutRecordFields(saved.header), context: { disableRevalidate: true } })
  }
  const footer = await payload.findGlobal({ slug: 'footer', depth: 0 })
  if (!footer.columns?.length) {
    await payload.updateGlobal({ slug: 'footer', data: withoutRecordFields(saved.footer), context: { disableRevalidate: true } })
  }
}

function withoutRecordFields(menu: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(menu).filter(([key]) => !['id', 'createdAt', 'updatedAt', 'logo'].includes(key)))
}
