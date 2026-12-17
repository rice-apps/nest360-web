import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "technologies_resource_groups_resources" DROP CONSTRAINT "technologies_resource_groups_resources_resource_id_resources_id_fk";
  
  ALTER TABLE "technologies_resource_groups_resources" ADD CONSTRAINT "technologies_resource_groups_resources_resource_id__b1da09c0_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE set null ON UPDATE no action;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "technologies_resource_groups_resources" DROP CONSTRAINT "technologies_resource_groups_resources_resource_id__b1da09c0_fk";
  
  ALTER TABLE "technologies_resource_groups_resources" ADD CONSTRAINT "technologies_resource_groups_resources_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE set null ON UPDATE no action;`)
}
