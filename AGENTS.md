## Context
(Add to this as the project evolves)

This is a web platform for [nest360](nest360.org), a nonprofit working on reducing preventable deaths in African hospitals. As part of this mission they host resource manuals, publish news stories, and curate content. Our task is to transition them from a limited Wordpress site towards a NextJS app that uses Payload as the CMS system.

Our platform should be intuitive in the admin dashboard for less technical Nest staff. The NextJS site should be useful and efficient for clinicians, visually appealing for donors, and extensible.

## Development 
Reviewable PR's matter. Tests are not always necessary, but for critical and more backend focused work lean on the side of having a few well scoped tests which focus on major cases. During development tests on headless browsers are valuable.

If an overall tasks composes several quite different pieces of work, place them in different commits. 

Watch out for duplicated work.

Reference Payload documentation as needed for features, it's better to use part of the Payload platform versus building a narrow implementation of a feature. However for npm, less packages for trivial features is absolutely better.

For frontend, mobile is a key consideration as many of the clinicians using the platform will exclusively be using mobile devices.

Security, in terms of ensuring the platform is secure against unauthorized users is important. The published site shouldn't be a major vector but the admin platform and data store is.

While not currently a priority in the MVP state, network bandwidth is a key consideration for the end product. Look at Lighthouse and existing work.

When working on changes to deployment (adding new env variables, major breaking changes) ensure there is a script or documentation to setup the latest work locally.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
