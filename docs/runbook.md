# Runbook: staff accounts, tests, bandwidth, resource migration

How to run the site's procedures. Setting up the project itself is in the [README](../README.md).

## Staff accounts

Registration is closed, including Payload's first-account screen. Roles:

- **Pending / Disabled:** no admin access. New accounts start here.
- **Editor:** creates, edits, publishes and trashes all site content (stories, resources, collections,
  technologies, pages, header and footer, uploads, tags, content types, authors), previews drafts, restores
  versions and rebuilds the search index. Edits only their own account.
- **Administrator:** also deletes permanently (including emptying the trash) and manages staff accounts and roles.

Every content and upload collection has Payload's [trash](https://payloadcms.com/docs/trash/overview). A
trashed item leaves the site and search until it's restored; files stay in storage until deleted for good.

**First administrator** (new database, or to recover access). Run in a trusted terminal with the target
environment loaded:

```sh
STAFF_ADMIN_EMAIL='person@example.org' STAFF_ADMIN_CONFIRM=yes npm run staff:setup-admin
```

This approves an existing account without touching its password. For a new account also set
`STAFF_ADMIN_NAME` and `STAFF_ADMIN_PASSWORD` (12+ characters, from a secret manager, never in shell history).
On Postgres it needs the production `PAYLOAD_SECRET` and won't fall back to SQLite. Then add staff under
**Users**, choosing a role and an initial password shared through a secure channel. Keep at least one
administrator. `PAYLOAD_AUTOLOGIN_EMAIL` is for development only and doesn't give pending accounts access.

## Tests

Each test makes its own throwaway SQLite database and upload folders: `local.db`, Neon and cloud storage are
never touched, and your `npm run dev` can keep running. Each ends with a `PASS:` line, or an `AssertionError`
saying what was expected.

| Command | What it checks |
|---|---|
| `npm run test:staff-access` | Roles, registration lockout and the trash rules above |
| `npm run test:search` | Site search results (`lib/data/search.ts`): matches, drafts left out, tag filters |
| `npm run test:resources-gallery` | `/resources`: counting, paging, sorting, search through project pages, filters, trash, default icons |
| `npm run test:migration` | The migration's page reader (synthetic pages) and an import into a throwaway database |
| `npm run test:article-page` | In headless Chrome: a built site shows an article's title from the database (about 2 minutes; `SKIP_BUILD=1` reuses `.next`) |

The browser test downloads Playwright's Chrome on first run (about 100 MB). New checks should compare what
visitors see (headings, links, text, slugs), not class names or internals.

## Bandwidth

Many visitors are on slow or expensive mobile connections. `npm run measure:bandwidth` builds the site,
loads `/resources`, the newest project page and the newest article on a phone-sized screen (first visit,
repeat visit, Slow 4G and 3G), and writes a report with data per page, the largest requests, timings and
screenshots to `bandwidth-reports/` (not committed). It uses the same database as `npm run dev`. Options:
`--skip-build`, `--url=<site>` (e.g. the Vercel deployment), `--project=<path>`, `--article=<path>`,
`--desktop`; see `--help`.

Still open, most valuable first (measure before and after):

- **Logo size:** `HeaderNav.tsx` and `SiteFooter.tsx` pass the upload's own width (`width={logo.width}`), so
  phones download a 1,000–2,000 px logo shown about 180 px wide, twice per page. Pass the displayed size, or
  upload an SVG.
- **Upload size limit:** `collections/Media.ts` stores originals as uploaded. Add
  `resizeOptions: { width: 2000, withoutEnlargement: true }` (and optionally WebP `formatOptions`).
- **AVIF:** `images: { formats: ['image/avif', 'image/webp'] }` in `next.config.ts`, about 20% smaller than
  WebP; the first request per image is slower to encode.
- **`/stories` paging:** `lib/data/articles.ts` loads every article (`pagination: false`).
- **Videos:** none are shown on pages yet. When they are, use `preload="none"` with a poster for uploads, and
  a click-to-load thumbnail for YouTube/Vimeo instead of the player's scripts.
- **File sizes:** show each file's size (Payload's `filesize`) on its download button and on "Download all".
- **Caching:** `/resources` and `/publications` call `connection()` and `[slug]` pages are `force-dynamic`, so
  their HTML is never cached. Cache them and revalidate on publish.

## Migrating nest360.org's resource hub

Imports the 27 cards on nest360.org/resources (plus a Dashboards page) into the site:

- each NEST360 page (e.g. Clinical Job Aids) becomes a **Project**, its sections becoming groups, and the
  card's picture on the hub its featured image;
- each file, video and chosen link on those pages becomes a **Resource**, with a content type, audience and
  language;
- the off-site cards (YouTube videos, a form, two websites) become video or link Resources.

A picture used on several hub cards is NEST360's generic placeholder and is left out; those cards show their
PDF preview or their content type's icon.

### 1. Prepare

```sh
npm run migration:prepare
```

Needs Python 3 (standard library only) and touches no database. It reads the hub, downloads every file and
picture into `.migration/downloads/` (gitignored; only new files on later runs), checks each is what its name
says, and writes `.migration/manifest.json`. Anything it can't fetch is listed as skipped. The settings are in
`scripts/migration/sources.json`: each card's content type, title fixes where a page's words don't work
(e.g. "Download"), and links to keep or leave out. A new card on the hub stops the run until it has settings.

### 2. Preview locally

```sh
npm run migration:import preview
PAYLOAD_SQLITE_FILE=.migration/preview.db DATABASE_URL= BLOB_READ_WRITE_TOKEN= npm run dev
```

This imports everything, published, into its own database (`.migration/preview.db`), with files in the local
`documents/` and `media/` folders. `local.db` is untouched. If `DATABASE_URL` is set, it reads (never writes)
that site's header and footer so the preview has the real menus. To start over, delete `preview.db`.

The preview has no accounts. Create one with a short `payload run` script calling
`payload.create({ collection: 'users', context: { staffBootstrap: true }, data: { email, password, name, role: 'admin' } })`
with the same `PAYLOAD_SQLITE_FILE`.

### 3. Import into the shared database

Needs `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN` (or S3) in `.env`; the importer refuses to run without shared
file storage.

```sh
npm run payload migrate          # content types and the resource audience/content type fields
npm run migration:import app     # as drafts for staff to review (add `publish` to publish)
```

Running it again is safe: existing records (matched by slug, trash included) are kept as they are, except
that one without a picture gets its card's picture. Each run writes `.migration/report-<target>.json`.

Afterwards, in the admin: summaries say where each resource came from ("Part of Clinical Job Aids (Bubble
CPAP)") and may want rewriting; content types are set per page; each imported page has a page tag named after
it; the "[Mock] …" resources on Neon can be deleted.
