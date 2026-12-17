import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

import { DONATE_URL } from '../fields/donateUrl'

// Points the header's Donate button at NEST360's every.org page. Only replaces an empty link or the
// placeholder "donate" (a page that doesn't exist); a link an editor chose is left alone.
// Data only: no schema change.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "header" SET "donate_url" = ${DONATE_URL}
    WHERE "donate_url" IS NULL OR trim("donate_url") IN ('', 'donate', '/donate');`)
}

// Puts back the old placeholder only where this migration's link is still in place
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`UPDATE "header" SET "donate_url" = 'donate' WHERE "donate_url" = ${DONATE_URL};`)
}
